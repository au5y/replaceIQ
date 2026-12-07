"""County jobs by industry from BLS QCEW annual averages (data.bls.gov open-data CSVs)."""
from __future__ import annotations

import logging

import pandas as pd

from . import config
from .sources import fetch

log = logging.getLogger(__name__)

# id -> (label, NAICS codes as used in the QCEW API path). Government is ownership-based (see below).
INDUSTRIES: dict[str, tuple[str, list[str]]] = {
    "healthcare": ("Healthcare", ["62"]),
    "tech": ("Tech & professional", ["51", "54"]),
    "education": ("Education", ["611"]),
    "manufacturing": ("Manufacturing", ["31_33"]),
    "finance": ("Finance & insurance", ["52"]),
    "government": ("Government", []),
    "construction": ("Construction", ["23"]),
    "energy": ("Energy & utilities", ["21", "22"]),
    "hospitality": ("Hospitality & food", ["72"]),
    "retail": ("Retail", ["44_45"]),
    "logistics": ("Transportation & logistics", ["48_49"]),
}
GOV_OWN = {"1", "2", "3"}  # federal, state, local
NUM = ["annual_avg_emplvl", "total_annual_wages", "oty_annual_avg_emplvl_chg"]


def _read(code: str) -> pd.DataFrame:
    url = f"{config.QCEW_BASE}/{config.QCEW_YEAR}/a/industry/{code}.csv"
    d = pd.read_csv(fetch(url, f"qcew_{config.QCEW_YEAR}_{code}.csv"), dtype=str)
    for c in NUM:
        d[c] = pd.to_numeric(d[c], errors="coerce").fillna(0)
    d["suppressed"] = d["disclosure_code"].fillna("").str.strip() == "N"
    return d


def _is_county(area: pd.Series) -> pd.Series:
    return area.str.fullmatch(r"\d{5}") & ~area.str.endswith("000") & ~area.str[:2].isin(config.EXCLUDED_STATE_FIPS)


def _aggregate(rows: pd.DataFrame) -> pd.DataFrame:
    """Sum disclosed rows per area. jobs is null when nothing was disclosed."""
    rows = rows.assign(
        disclosed=~rows["suppressed"],
        emp=rows["annual_avg_emplvl"].where(~rows["suppressed"], 0),
        wages=rows["total_annual_wages"].where(~rows["suppressed"], 0),
        chg=rows["oty_annual_avg_emplvl_chg"].where(~rows["suppressed"], 0),
    )
    g = rows.groupby("area_fips").agg(
        jobs=("emp", "sum"), wages=("wages", "sum"), chg=("chg", "sum"),
        any_disclosed=("disclosed", "any"), any_suppressed=("suppressed", "any"),
    )
    g.loc[~g["any_disclosed"], ["jobs", "wages", "chg"]] = None
    return g


def load_jobs(geo_ids: pd.Series, county_to_cbsa: dict[str, str]) -> pd.DataFrame:
    """One row per (geo_id, industry): jobs, weekly wage, 1-yr change, location quotient, metro jobs, norms."""
    total = _read("10")
    tot_rows = total[total["own_code"] == "0"].set_index("area_fips")["annual_avg_emplvl"]

    frames = []
    for ind, (_, codes) in INDUSTRIES.items():
        if ind == "government":
            rows = total[total["own_code"].isin(GOV_OWN)]
        else:
            rows = pd.concat([_read(c) for c in codes], ignore_index=True)
            rows = rows[rows["own_code"].isin({"1", "2", "3", "5"})]
        g = _aggregate(rows)
        us = g.loc["US000"]
        us_share = us["jobs"] / tot_rows["US000"]

        c = g[_is_county(pd.Series(g.index, index=g.index))].copy()
        c["county_total"] = tot_rows.reindex(c.index)
        c["lq"] = (c["jobs"] / c["county_total"]) / us_share
        c["weekly_wage"] = (c["wages"] / c["jobs"] / 52).where(c["jobs"] > 0)
        prior = c["jobs"] - c["chg"]
        c["pct_chg_1yr"] = (c["chg"] / prior).where(prior > 0)
        c = c.rename_axis("geo_id").reset_index()

        # Metro/micro area total = sum of its counties' disclosed jobs (QCEW sector files have no CBSA rows).
        c["cbsa"] = c["geo_id"].map(county_to_cbsa)
        c["metro_jobs"] = c["cbsa"].map(c.groupby("cbsa")["jobs"].sum(min_count=1))
        c["industry"] = ind
        c["partial"] = c["any_suppressed"] & c["any_disclosed"]
        frames.append(c[["geo_id", "industry", "jobs", "weekly_wage", "pct_chg_1yr", "lq", "metro_jobs", "partial"]])

    jobs = pd.concat(frames, ignore_index=True)
    # Every county gets a row per industry, so a fully suppressed county is explicit, not absent.
    grid = pd.MultiIndex.from_product([sorted(set(geo_ids)), list(INDUSTRIES)], names=["geo_id", "industry"])
    jobs = jobs.set_index(["geo_id", "industry"]).reindex(grid).reset_index()
    jobs["partial"] = jobs["partial"].fillna(False).astype(bool)
    jobs["suppressed"] = jobs["jobs"].isna()

    for col, norm in (("jobs", "norm_count"), ("lq", "norm_concentration"), ("weekly_wage", "norm_pay")):
        r = jobs.groupby("industry")[col].rank(pct=True, method="average")
        lo = r.groupby(jobs["industry"]).transform("min")
        hi = r.groupby(jobs["industry"]).transform("max")
        jobs[norm] = (r - lo) / (hi - lo)
    # Suppression means few employers (BLS disclosure rule): count them at the bottom for job count.
    jobs.loc[jobs["suppressed"], "norm_count"] = 0.0

    log.info("jobs    %d county-industry rows, %.0f%% suppressed",
             len(jobs), 100 * jobs["suppressed"].mean())
    return jobs
