"""Download + parse each upstream source into a pandas DataFrame keyed by geo_id or state_fips."""
from __future__ import annotations

import io
import json
import logging
import zipfile
from pathlib import Path

import pandas as pd
import requests
import shapefile  # pyshp

from . import config

log = logging.getLogger(__name__)
HEADERS = {"User-Agent": "relocateiq-etl/1.0"}


def fetch(url: str, name: str | None = None) -> Path:
    config.RAW_DIR.mkdir(parents=True, exist_ok=True)
    dest = config.RAW_DIR / (name or url.rsplit("/", 1)[-1])
    if dest.exists() and dest.stat().st_size > 0 and not config.FORCE_DOWNLOAD:
        log.info("cached  %s", dest.name)
        return dest
    log.info("fetch   %s", url)
    with requests.get(url, headers=HEADERS, stream=True, timeout=300) as r:
        r.raise_for_status()
        tmp = dest.with_suffix(dest.suffix + ".part")
        with open(tmp, "wb") as f:
            for chunk in r.iter_content(1 << 20):
                f.write(chunk)
        tmp.rename(dest)
    return dest


# ---------------------------------------------------------------- ACS (Census)

ACS_TABLES = {
    "B25077": [("B25077_E001", "median_home_value")],
    "B01002": [("B01002_E001", "median_age")],
    "B01003": [("B01003_E001", "population")],
    "B19013": [("B19013_E001", "median_household_income")],
    # Means of transportation to work (workers 16+)
    "B08301": [("B08301_E001", "workers"), ("B08301_E010", "commute_transit"), ("B08301_E018", "commute_bike"),
               ("B08301_E019", "commute_walk"), ("B08301_E021", "commute_home")],
}


def load_acs() -> pd.DataFrame:
    """ACS 5-year table-based summary files (no API key needed)."""
    frames = []
    for table, cols in ACS_TABLES.items():
        fname = f"acsdt5y{config.ACS_YEAR}-{table.lower()}.dat"
        path = fetch(f"{config.ACS_SF_BASE}/{fname}")
        rows = []
        with open(path, encoding="utf-8") as f:
            header = f.readline().rstrip("\n").split("|")
            idx = [header.index(col) for col, _ in cols]
            for line in f:
                if not line.startswith("0500000US"):
                    continue
                parts = line.rstrip("\n").split("|")
                rows.append([parts[0][9:]] + [parts[i] for i in idx])
        df = pd.DataFrame(rows, columns=["geo_id"] + [out for _, out in cols]).set_index("geo_id")
        for _, out in cols:
            df[out] = pd.to_numeric(df[out], errors="coerce")
            df.loc[df[out] < 0, out] = None  # Census jam values (-666666666 etc.)
        frames.append(df)
    acs = pd.concat(frames, axis=1).reset_index()
    acs["state_fips"] = acs["geo_id"].str[:2]
    return acs[~acs["state_fips"].isin(config.EXCLUDED_STATE_FIPS)]


# ---------------------------------------------------------------- Geometry


def _shp_records(zip_path: Path):
    with zipfile.ZipFile(zip_path) as z:
        base = next(n[:-4] for n in z.namelist() if n.endswith(".shp"))
        r = shapefile.Reader(
            shp=io.BytesIO(z.read(base + ".shp")),
            shx=io.BytesIO(z.read(base + ".shx")),
            dbf=io.BytesIO(z.read(base + ".dbf")),
            encoding="utf-8",
        )
        return list(r.iterShapeRecords())


def _round_geom(geo: dict, nd: int = 4) -> dict:
    def rnd(c):
        if isinstance(c[0], (int, float)):
            return [round(c[0], nd), round(c[1], nd)]
        return [rnd(x) for x in c]

    return {"type": geo["type"], "coordinates": rnd(geo["coordinates"])}


def load_geometry() -> pd.DataFrame:
    """County names + write simplified county/state GeoJSON for the web map."""
    county_zip = fetch(config.GEO_COUNTY_URL)
    state_zip = fetch(config.GEO_STATE_URL)
    config.PUBLIC_DIR.mkdir(parents=True, exist_ok=True)

    names, features = [], []
    for sr in _shp_records(county_zip):
        rec = sr.record.as_dict()
        if rec["STATEFP"] in config.EXCLUDED_STATE_FIPS:
            continue
        names.append({"geo_id": rec["GEOID"], "county_name": rec["NAMELSAD"]})
        features.append({
            "type": "Feature",
            "properties": {"GEOID": rec["GEOID"], "name": rec["NAMELSAD"], "state": rec["STUSPS"]},
            "geometry": _round_geom(sr.shape.__geo_interface__),
        })
    _write_geojson(config.PUBLIC_DIR / "counties.geojson", features)

    state_features = []
    for sr in _shp_records(state_zip):
        rec = sr.record.as_dict()
        if rec["STATEFP"] in config.EXCLUDED_STATE_FIPS:
            continue
        state_features.append({
            "type": "Feature",
            "properties": {"STATEFP": rec["STATEFP"], "abbr": rec["STUSPS"]},
            "geometry": _round_geom(sr.shape.__geo_interface__),
        })
    _write_geojson(config.PUBLIC_DIR / "states.geojson", state_features)
    log.info("geojson %d counties, %d states", len(features), len(state_features))
    return pd.DataFrame(names)


def _write_geojson(path: Path, features: list) -> None:
    with open(path, "w") as f:
        json.dump({"type": "FeatureCollection", "features": features}, f, separators=(",", ":"))


# ---------------------------------------------------------------- Regional Price Parities (BEA)


def _read_bea_zip(url: str, prefix: str) -> pd.DataFrame:
    path = fetch(url)
    with zipfile.ZipFile(path) as z:
        name = next(n for n in z.namelist() if n.startswith(prefix) and n.endswith(".csv"))
        df = pd.read_csv(z.open(name), dtype=str, encoding="latin-1")
    df = df[df["LineCode"].str.strip() == "1"].copy()  # RPPs: All items
    df["GeoFIPS"] = df["GeoFIPS"].str.strip().str.strip('"')
    year = config.RPP_YEAR or max(c for c in df.columns if c.isdigit())
    df["rpp"] = pd.to_numeric(df[year], errors="coerce")
    df["rpp_year"] = year
    return df[["GeoFIPS", "GeoName", "rpp", "rpp_year"]]


def load_cbsa() -> pd.DataFrame:
    """County -> CBSA (metropolitan and micropolitan) from OMB delineations."""
    d = pd.read_excel(fetch(config.CBSA_URL), header=2, dtype=str)
    d = d.dropna(subset=["FIPS State Code", "FIPS County Code"])
    return pd.DataFrame({
        "geo_id": d["FIPS State Code"] + d["FIPS County Code"],
        "cbsa": d["CBSA Code"],
        "cbsa_title": d["CBSA Title"],
        "metro": d["Metropolitan/Micropolitan Statistical Area"] == "Metropolitan Statistical Area",
    })


def load_rpp(geo_ids: pd.Series) -> tuple[pd.DataFrame, pd.DataFrame]:
    """County RPP = its metro area's RPP, else the state's non-metro portion.

    Returns (county_rpp, state_rpp).
    """
    msa = _read_bea_zip(config.BEA_MSA_RPP_URL, "MARPP").set_index("GeoFIPS")
    portion = _read_bea_zip(config.BEA_PORTION_RPP_URL, "PARPP").set_index("GeoFIPS")
    state = _read_bea_zip(config.BEA_STATE_RPP_URL, "SARPP")

    cbsa = load_cbsa()
    cbsa = cbsa[cbsa["metro"]]
    county_to_msa = dict(zip(cbsa["geo_id"], cbsa["cbsa"]))

    rows = []
    for gid in geo_ids:
        st = gid[:2]
        code = county_to_msa.get(gid)
        if code and code in msa.index and pd.notna(msa.at[code, "rpp"]):
            src = msa.loc[code]
        elif code and f"{st}998" in portion.index:
            src = portion.loc[f"{st}998"]  # metro county whose MSA BEA doesn't publish
        elif f"{st}999" in portion.index and pd.notna(portion.at[f"{st}999", "rpp"]):
            src = portion.loc[f"{st}999"]
        else:  # states with no non-metro portion (NJ, RI, DC) or missing rows
            src = state.set_index("GeoFIPS").loc[f"{st}000"]
        rows.append({
            "geo_id": gid,
            "rpp": src["rpp"],
            "rpp_area": str(src["GeoName"]).replace(" *", "").strip(),
            "rpp_year": src["rpp_year"],
        })

    state = state[state["GeoFIPS"].str.endswith("000") & (state["GeoFIPS"] != "00000")]
    state_rpp = pd.DataFrame({"state_fips": state["GeoFIPS"].str[:2], "rpp_state": state["rpp"]})
    return pd.DataFrame(rows), state_rpp


# ---------------------------------------------------------------- Elections


def load_election(acs_geo_ids: pd.Series) -> tuple[pd.DataFrame, str]:
    """Per-county two-party-agnostic shares: dem_pct, rep_pct, margin_rep (rep - dem, fraction)."""
    if config.ELECTION_MIT_FILE.exists():
        df = _load_mit(config.ELECTION_MIT_FILE)
        source = "mit"
    else:
        df = _load_tonmcg(fetch(config.ELECTION_CSV_URL, f"pres_{config.ELECTION_YEAR}.csv"))
        source = "github:tonmcg"

    df["state_fips"] = df["geo_id"].str[:2]
    # DC is reported by ward in some sources: collapse to the single county-equivalent.
    dc = df[df["state_fips"] == "11"]
    if len(dc) > 1:
        dc_row = dc[["dem", "rep", "total"]].sum().to_frame().T.assign(geo_id="11001", state_fips="11")
        df = pd.concat([df[df["state_fips"] != "11"], dc_row], ignore_index=True)
    # Alaska reports by state house district, not borough: use the statewide result for every borough.
    ak = df[df["state_fips"] == "02"][["dem", "rep", "total"]].sum()
    df = df[df["state_fips"] != "02"]
    ak_ids = [g for g in acs_geo_ids if g.startswith("02")]
    ak_rows = pd.DataFrame({"geo_id": ak_ids, "dem": ak["dem"], "rep": ak["rep"], "total": ak["total"],
                            "election_note": "Alaska reports by house district; statewide result shown"})
    df = pd.concat([df, ak_rows], ignore_index=True)
    # Kalawao County, HI has no polling place; its residents vote in Maui County.
    if "15005" in set(acs_geo_ids) and "15005" not in set(df["geo_id"]):
        maui = df[df["geo_id"] == "15009"].assign(geo_id="15005", election_note="Votes counted with Maui County")
        df = pd.concat([df, maui], ignore_index=True)

    df["dem_pct"] = df["dem"] / df["total"]
    df["rep_pct"] = df["rep"] / df["total"]
    df["margin_rep"] = df["rep_pct"] - df["dem_pct"]
    cols = ["geo_id", "dem_pct", "rep_pct", "margin_rep", "election_note"]
    if "election_note" not in df:
        df["election_note"] = None
    return df[cols], source


def _load_tonmcg(path: Path) -> pd.DataFrame:
    d = pd.read_csv(path, dtype={"county_fips": str})
    d["geo_id"] = d["county_fips"].str.zfill(5)
    return d.rename(columns={"votes_dem": "dem", "votes_gop": "rep", "total_votes": "total"})[
        ["geo_id", "dem", "rep", "total"]]


def _load_mit(path: Path) -> pd.DataFrame:
    sep = "\t" if path.suffix == ".tab" else ","
    d = pd.read_csv(path, sep=sep, dtype={"county_fips": str})
    d["county_fips"] = d["county_fips"].where(d["state_po"] != "DC", "11001")
    d = d[(d["year"] == int(config.ELECTION_YEAR)) & d["county_fips"].notna()]
    d["geo_id"] = d["county_fips"].str.replace(r"\.0$", "", regex=True).str.zfill(5)
    # MIT splits some states by vote mode; "TOTAL" rows exist only in some states.
    has_total = d.groupby("geo_id")["mode"].transform(lambda m: (m == "TOTAL").any())
    d = d[~has_total | (d["mode"] == "TOTAL")]
    votes = d.pivot_table(index="geo_id", columns="party", values="candidatevotes", aggfunc="sum").fillna(0)
    total = d.groupby(["geo_id", "mode"])["totalvotes"].first().groupby("geo_id").sum()
    return pd.DataFrame({"dem": votes.get("DEMOCRAT", 0), "rep": votes.get("REPUBLICAN", 0),
                         "total": total}).reset_index()


# ---------------------------------------------------------------- Zillow (display only)


def load_zillow() -> tuple[pd.DataFrame, str | None]:
    if not config.ZILLOW_ENABLED:
        return pd.DataFrame(columns=["geo_id", "zhvi_home_value"]), None
    d = pd.read_csv(fetch(config.ZILLOW_URL, "zillow_county_zhvi.csv"),
                    dtype={"StateCodeFIPS": str, "MunicipalCodeFIPS": str})
    d = d.copy()
    date_cols = [c for c in d.columns if c[:2] in ("19", "20")]
    latest = date_cols[-1]
    d["geo_id"] = d["StateCodeFIPS"].str.zfill(2) + d["MunicipalCodeFIPS"].str.zfill(3)
    return d[["geo_id", latest]].rename(columns={latest: "zhvi_home_value"}), latest


# ---------------------------------------------------------------- State policies


def load_policies() -> pd.DataFrame:
    p = pd.read_csv(config.POLICIES_CSV, dtype={"state_fips": str})
    p["state_fips"] = p["state_fips"].str.zfill(2)
    for col in ("permitless_carry", "age_verification_law"):
        p[col] = p[col].astype(str).str.lower().map({"true": True, "false": False})
    return p
