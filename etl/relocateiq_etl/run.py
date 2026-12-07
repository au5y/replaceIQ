"""Master ETL: python -m relocateiq_etl.run"""
from __future__ import annotations

import logging
from pathlib import Path

import pandas as pd
import psycopg

from . import config, jobs as jobs_src, lifestyle as lifestyle_src, sources

log = logging.getLogger("relocateiq_etl")


def percentile_score(s: pd.Series, higher_is_better: bool) -> pd.Series:
    """Percentile rank in 0..1. Robust to outliers, unlike min-max."""
    r = s.rank(pct=True, method="average")
    r = (r - r.min()) / (r.max() - r.min())
    return r if higher_is_better else 1 - r


def build() -> tuple[pd.DataFrame, pd.DataFrame, list[dict], pd.DataFrame | None, pd.DataFrame | None]:
    policies = sources.load_policies()
    acs = sources.load_acs()
    names = sources.load_geometry()
    rpp, state_rpp = sources.load_rpp(acs["geo_id"])
    election, election_src = sources.load_election(acs["geo_id"])
    zillow, zillow_month = sources.load_zillow()
    cbsa = sources.load_cbsa()

    c = (acs.merge(names, on="geo_id", how="left")
            .merge(rpp, on="geo_id", how="left")
            .merge(election, on="geo_id", how="left")
            .merge(zillow, on="geo_id", how="left")
            .merge(cbsa[["geo_id", "cbsa_title"]], on="geo_id", how="left"))

    missing_name = c["county_name"].isna()
    if missing_name.any():
        log.warning("no geometry for %s", c.loc[missing_name, "geo_id"].tolist())
        c = c[~missing_name]
    no_vote = c["margin_rep"].isna()
    if no_vote.any():
        log.warning("no election result for %d counties: %s", no_vote.sum(), c.loc[no_vote, "geo_id"].tolist())
    unmatched = set(election["geo_id"]) - set(c["geo_id"])
    if unmatched:
        log.warning("election geo_ids with no ACS county: %s", sorted(unmatched))

    c["price_to_income"] = c["median_home_value"] / c["median_household_income"]
    c["norm_affordability"] = percentile_score(c["price_to_income"], higher_is_better=False)
    c["norm_cost_of_living"] = percentile_score(c["rpp"], higher_is_better=False)

    states = policies.merge(state_rpp, on="state_fips", how="left")
    missing_states = set(c["state_fips"]) - set(states["state_fips"])
    if missing_states:
        raise SystemExit(f"state_policies.csv is missing states: {sorted(missing_states)}")

    rpp_year = c["rpp_year"].dropna().iloc[0]
    meta = [
        {"key": "acs", "name": "U.S. Census Bureau, ACS 5-Year Estimates (B25077, B01002, B01003, B19013)",
         "url": config.ACS_SF_BASE, "vintage": f"{int(config.ACS_YEAR) - 4}-{config.ACS_YEAR}"},
        {"key": "rpp", "name": "BEA Regional Price Parities (metro areas; state non-metro portions)",
         "url": "https://www.bea.gov/data/prices-inflation/regional-price-parities-state-and-metro-area",
         "vintage": rpp_year},
        {"key": "cbsa", "name": "OMB/Census CBSA delineations (county to metro mapping)",
         "url": config.CBSA_URL, "vintage": config.CBSA_YEAR},
        {"key": "election",
         "name": ("MIT Election Data and Science Lab, County Presidential Returns" if election_src == "mit"
                  else "County presidential returns (tonmcg/US_County_Level_Election_Results_08-24)"),
         "url": ("https://doi.org/10.7910/DVN/VOQCHQ" if election_src == "mit" else config.ELECTION_CSV_URL),
         "vintage": config.ELECTION_YEAR},
        {"key": "geometry", "name": "Census cartographic boundary files, 1:20M",
         "url": config.GEO_COUNTY_URL, "vintage": config.GEO_YEAR},
        {"key": "policies", "name": "Curated state policy table (state_policies.csv)",
         "url": "https://www.guttmacher.org/state-policy ; https://giffords.org/lawcenter/gun-laws/ ; "
                "https://www.freespeechcoalition.com/age-verification-bills",
         "vintage": pd.Timestamp(Path(config.POLICIES_CSV).stat().st_mtime, unit="s").strftime("%Y-%m-%d")},
    ]
    jobs = None
    if config.JOBS_ENABLED:
        jobs = jobs_src.load_jobs(c["geo_id"], dict(zip(cbsa["geo_id"], cbsa["cbsa"])))
        meta.append({"key": "jobs", "name": "BLS Quarterly Census of Employment and Wages (QCEW), annual averages",
                     "url": "https://www.bls.gov/cew/", "vintage": config.QCEW_YEAR})
    lifestyle = None
    if config.LIFESTYLE_ENABLED:
        lifestyle = lifestyle_src.load_lifestyle(c)
        meta += [
            {"key": "walkability", "name": "EPA National Walkability Index (with transit-stop distance)",
             "url": "https://www.epa.gov/smartgrowth/smart-location-mapping", "vintage": "2021"},
            {"key": "climate", "name": "NOAA nClimDiv county temperature and precipitation",
             "url": "https://www.ncei.noaa.gov/access/monitoring/climate-at-a-glance/county/",
             "vintage": f"{config.NORMALS_START}-{config.NORMALS_END} averages"},
            {"key": "sunshine", "name": "NASA POWER cloud-cover climatology",
             "url": "https://power.larc.nasa.gov/", "vintage": "long-term average"},
            {"key": "gazetteer", "name": "Census Gazetteer (land and water area)",
             "url": config.GAZETTEER_URL, "vintage": config.GEO_YEAR},
        ]
    if zillow_month:
        meta.append({"key": "zillow", "name": "Zillow Home Value Index (ZHVI), mid-tier, smoothed (display only)",
                     "url": "https://www.zillow.com/research/data/", "vintage": zillow_month})
    return c, states, meta, jobs, lifestyle


def _none(v):
    return None if pd.isna(v) else v


def _int(v):
    return None if pd.isna(v) else int(round(v))


def load(c: pd.DataFrame, states: pd.DataFrame, meta: list[dict], jobs: pd.DataFrame | None,
         lifestyle: pd.DataFrame | None) -> None:
    schema = (Path(__file__).parent / "schema.sql").read_text()
    with psycopg.connect(config.DATABASE_URL) as conn, conn.cursor() as cur:
        cur.execute(schema)
        cur.execute("TRUNCATE county_lifestyle, county_jobs, industries, county_scores_normalized, counties, states, data_sources")
        cur.executemany(
            """INSERT INTO states VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
            [(r.state_fips, r.state_name, r.state_abbr, r.abortion_status, _none(r.abortion_detail),
              r.gun_law_tier, bool(r.permitless_carry), bool(r.age_verification_law),
              _none(r.rpp_state), _none(r.notes)) for r in states.itertuples()],
        )
        cur.executemany(
            """INSERT INTO counties VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
            [(r.geo_id, r.state_fips, r.county_name, _int(r.population), _int(r.median_home_value),
              _int(r.median_household_income), _none(r.median_age), _int(r.zhvi_home_value),
              _none(r.rpp), _none(r.rpp_area), _none(r.dem_pct), _none(r.rep_pct),
              _none(r.margin_rep), _none(r.election_note), _none(r.cbsa_title)) for r in c.itertuples()],
        )
        cur.executemany(
            "INSERT INTO county_scores_normalized VALUES (%s,%s,%s,%s)",
            [(r.geo_id, _none(r.price_to_income), _none(r.norm_affordability), _none(r.norm_cost_of_living))
             for r in c.itertuples()],
        )
        cur.executemany(
            "INSERT INTO data_sources (key, name, url, vintage) VALUES (%(key)s,%(name)s,%(url)s,%(vintage)s)",
            meta,
        )
        if jobs is not None:
            cur.executemany("INSERT INTO industries VALUES (%s,%s,%s)",
                            [(k, label, "+".join(codes) or "gov ownership")
                             for k, (label, codes) in jobs_src.INDUSTRIES.items()])
            cur.executemany(
                "INSERT INTO county_jobs VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
                [(r.geo_id, r.industry, _int(r.jobs), _int(r.weekly_wage), _none(r.pct_chg_1yr), _none(r.lq),
                  _int(r.metro_jobs), bool(r.partial), bool(r.suppressed), _none(r.norm_count),
                  _none(r.norm_concentration), _none(r.norm_pay)) for r in jobs.itertuples()],
            )
        if lifestyle is not None:
            cols = ["geo_id", "walk_index", "transit_stop_access_pct", "transit_commute_pct", "walk_bike_commute_pct",
                    "work_from_home_pct", "summer_high_f", "winter_low_f", "annual_precip_in", "sunny_pct",
                    "water_pct", "norm_walkability", "norm_transit", "norm_sunshine", "norm_water"]
            cur.executemany(
                f"INSERT INTO county_lifestyle ({','.join(cols)}) VALUES ({','.join(['%s'] * len(cols))})",
                [tuple(_none(v) for v in row) for row in lifestyle[cols].itertuples(index=False)],
            )
    log.info("loaded %d states, %d counties, %d county-industry rows",
             len(states), len(c), 0 if jobs is None else len(jobs))


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)-7s %(message)s")
    load(*build())


if __name__ == "__main__":
    main()
