"""Lifestyle & climate per county: walkability, transit, climate normals, sunshine, water."""
from __future__ import annotations

import io
import json
import logging
import re
import zipfile
from concurrent.futures import ThreadPoolExecutor

import pandas as pd
import requests

from . import config
from .sources import HEADERS, fetch

log = logging.getLogger(__name__)

# Older county codes in pre-2020 datasets -> current county-equivalents.
LEGACY_COUNTY = {"46113": ["46102"], "02270": ["02158"], "51515": ["51019"], "02261": ["02063", "02066"]}
# Connecticut planning regions -> the legacy county covering most of each (for datasets still on old counties).
CT_REGION_TO_COUNTY = {
    "09110": "09003", "09120": "09001", "09130": "09007", "09140": "09009", "09150": "09015",
    "09160": "09005", "09170": "09009", "09180": "09011", "09190": "09001",
}

# NOAA nClimDiv state codes (alphabetical, CONUS then 49 HI, 50 AK) -> state FIPS.
NCDC_STATE = dict(zip(
    [f"{i:02d}" for i in range(1, 51)],
    ["01", "04", "05", "06", "08", "09", "10", "12", "13", "16", "17", "18", "19", "20", "21", "22", "23", "24",
     "25", "26", "27", "28", "29", "30", "31", "32", "33", "34", "35", "36", "37", "38", "39", "40", "41", "42",
     "44", "45", "46", "47", "48", "49", "50", "51", "53", "54", "55", "56", "15", "02"],
))


def _to_current(df: pd.DataFrame, geo_ids: pd.Series) -> pd.DataFrame:
    """Re-key a frame indexed by legacy geo_ids onto the current county list."""
    out = df.copy()
    for old, news in LEGACY_COUNTY.items():
        if old in out.index:
            for new in news:
                if new not in out.index:
                    out.loc[new] = out.loc[old]
    for region, county in CT_REGION_TO_COUNTY.items():
        if region not in out.index and county in out.index:
            out.loc[region] = out.loc[county]
    return out.reindex(pd.Index(geo_ids, name="geo_id"))


# ---------------------------------------------------------------- Climate (NOAA nClimDiv)


def _climdiv_file(element: str) -> str:
    if config.CLIMDIV_VERSION:
        return f"climdiv-{element}cy-{config.CLIMDIV_VERSION}"
    pattern = rf"climdiv-{element}cy-v[0-9.]+-\d{{8}}"
    cached = sorted(p.name for p in config.RAW_DIR.glob(f"climdiv-{element}cy-*") if re.fullmatch(pattern, p.name))
    if cached and not config.FORCE_DOWNLOAD:
        return cached[-1]  # newest file already downloaded; FORCE_DOWNLOAD=true checks NOAA for a newer one
    html = requests.get(config.CLIMDIV_BASE + "/", headers=HEADERS, timeout=60).text
    names = sorted(set(re.findall(pattern, html)))
    if not names:
        raise RuntimeError(f"no climdiv {element} file listed at {config.CLIMDIV_BASE}")
    return names[-1]


def _climdiv(element: str) -> pd.DataFrame:
    name = _climdiv_file(element)
    rows = []
    with open(fetch(f"{config.CLIMDIV_BASE}/{name}", name)) as f:
        for line in f:
            year = int(line[7:11])
            if not config.NORMALS_START <= year <= config.NORMALS_END:
                continue
            st = NCDC_STATE.get(line[0:2])
            if st is None:
                continue
            vals = [float(v) for v in line[11:].split()]
            rows.append([st + line[2:5], year, *vals])
    df = pd.DataFrame(rows, columns=["geo_id", "year", *range(1, 13)])
    return df.replace([-99.99, -9.99], None)


def load_climate(geo_ids: pd.Series) -> pd.DataFrame:
    """1991-2020 normals: summer (Jun-Aug) average high, winter (Dec-Feb) average low, annual precipitation."""
    tmax, tmin, pcpn = _climdiv("tmax"), _climdiv("tmin"), _climdiv("pcpn")
    climate = pd.DataFrame({
        "summer_high_f": tmax.groupby("geo_id")[[6, 7, 8]].mean().mean(axis=1),
        "winter_low_f": tmin.groupby("geo_id")[[12, 1, 2]].mean().mean(axis=1),
        "annual_precip_in": pcpn.set_index("geo_id")[list(range(1, 13))].sum(axis=1).groupby("geo_id").mean(),
    })
    # Washington, DC is filed under Maryland (NCDC 18, county 511) in nClimDiv.
    if "24511" in climate.index:
        climate.loc["11001"] = climate.loc["24511"]
    return _to_current(climate, geo_ids)


# ---------------------------------------------------------------- Walkability + transit stops (EPA)


def load_walkability(geo_ids: pd.Series) -> pd.DataFrame:
    """Population-weighted National Walkability Index and share of residents within 1/4 mile of transit."""
    from pyogrio.raw import read

    path = fetch(config.WALKABILITY_URL, "WalkabilityIndex.zip")
    meta, _, _, fields = read(f"/vsizip/{path}/Natl_WI.gdb", read_geometry=False,
                              columns=["STATEFP", "COUNTYFP", "TotPop", "NatWalkInd", "D4A"])
    f = dict(zip(meta["fields"], fields))  # GDAL returns fields in file order, not request order
    bg = pd.DataFrame({"geo_id": f["STATEFP"].astype(str) + f["COUNTYFP"].astype(str), "pop": f["TotPop"],
                       "walk": f["NatWalkInd"], "d4a": f["D4A"]})
    bg = bg[bg["pop"] > 0]
    # D4A = meters from the block group's population center to the nearest transit stop; -99999 = none.
    bg["near_transit"] = ((bg["d4a"] >= 0) & (bg["d4a"] <= 402)).astype(float)
    g = bg.groupby("geo_id")
    out = pd.DataFrame({
        "walk_index": g.apply(lambda d: (d["walk"] * d["pop"]).sum() / d["pop"].sum(), include_groups=False),
        "transit_stop_access_pct": g.apply(lambda d: (d["near_transit"] * d["pop"]).sum() / d["pop"].sum(),
                                           include_groups=False),
    })
    return _to_current(out, geo_ids)


# ---------------------------------------------------------------- Water area + interior points (Census)


def load_gazetteer(geo_ids: pd.Series) -> pd.DataFrame:
    path = fetch(config.GAZETTEER_URL, f"gaz_counties_{config.GEO_YEAR}.zip")
    with zipfile.ZipFile(path) as z:
        raw = z.read(z.namelist()[0]).decode("utf-8")
    d = pd.read_csv(io.StringIO(raw), sep="\t", dtype={"GEOID": str})
    d.columns = [c.strip() for c in d.columns]
    d = d.set_index("GEOID")
    return pd.DataFrame({
        "water_pct": d["AWATER"] / (d["ALAND"] + d["AWATER"]),
        "lat": d["INTPTLAT"], "lon": d["INTPTLONG"],
    }).reindex(pd.Index(geo_ids, name="geo_id"))


# ---------------------------------------------------------------- Sunshine (NASA POWER)


def load_sunshine(points: pd.DataFrame) -> pd.Series:
    """Annual clear-sky share (100 - cloud amount %) at each county's interior point.

    POWER's cloud data is on a ~1 degree grid, so points are snapped to 0.5 degrees and de-duplicated.
    Results are cached in data/raw/nasa_power_cloud.json.
    """
    cache_path = config.RAW_DIR / "nasa_power_cloud.json"
    cache: dict[str, float | None] = json.loads(cache_path.read_text()) if cache_path.exists() else {}
    snap = points.dropna().assign(
        key=lambda d: (d["lat"] * 2).round().div(2).astype(str) + "," + (d["lon"] * 2).round().div(2).astype(str))
    todo = sorted(set(snap["key"]) - set(cache))

    def get(key: str):
        lat, lon = key.split(",")
        params = {"parameters": "CLOUD_AMT", "community": "RE", "latitude": lat, "longitude": lon, "format": "JSON"}
        for attempt in range(3):
            try:
                r = requests.get(config.NASA_POWER_URL, params=params, headers=HEADERS, timeout=60)
                r.raise_for_status()
                v = r.json()["properties"]["parameter"]["CLOUD_AMT"]["ANN"]
                return key, None if v == -999 else 100 - v
            except Exception as e:  # noqa: BLE001 - network flakiness; retry then give up on this point
                if attempt == 2:
                    log.warning("nasa power %s failed: %s", key, e)
        return key, None

    if todo:
        log.info("fetch   NASA POWER cloud cover for %d grid points", len(todo))
        with ThreadPoolExecutor(max_workers=8) as pool:
            for i, (key, val) in enumerate(pool.map(get, todo), 1):
                cache[key] = val
                if i % 200 == 0:
                    cache_path.write_text(json.dumps(cache))
        cache_path.write_text(json.dumps(cache))
    return snap["key"].map(cache).rename("sunny_pct").reindex(points.index)


# ---------------------------------------------------------------- Combine


def _pct(s: pd.Series) -> pd.Series:
    r = s.rank(pct=True, method="average")
    return (r - r.min()) / (r.max() - r.min())


def load_lifestyle(acs: pd.DataFrame) -> pd.DataFrame:
    geo_ids = acs["geo_id"]
    gaz = load_gazetteer(geo_ids)
    out = pd.concat([load_walkability(geo_ids), load_climate(geo_ids), gaz[["water_pct"]]], axis=1)
    out["sunny_pct"] = load_sunshine(gaz[["lat", "lon"]])

    a = acs.set_index("geo_id")
    workers = a["workers"].where(a["workers"] > 0)
    out["transit_commute_pct"] = a["commute_transit"] / workers
    out["walk_bike_commute_pct"] = (a["commute_walk"] + a["commute_bike"]) / workers
    out["work_from_home_pct"] = a["commute_home"] / workers

    out["norm_walkability"] = _pct(out["walk_index"])
    # Transit = how many people use it, and how many live near a stop.
    out["norm_transit"] = pd.concat([_pct(out["transit_commute_pct"]), _pct(out["transit_stop_access_pct"])],
                                    axis=1).mean(axis=1)
    out["norm_sunshine"] = _pct(out["sunny_pct"])
    out["norm_water"] = _pct(out["water_pct"])
    log.info("lifestyle %d counties; missing walk %d, climate %d, sun %d",
             len(out), out["walk_index"].isna().sum(), out["summer_high_f"].isna().sum(), out["sunny_pct"].isna().sum())
    return out.reset_index()
