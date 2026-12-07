import os
from pathlib import Path


def env(name: str, default: str) -> str:
    return os.environ.get(name, default)


DATABASE_URL = env("DATABASE_URL", "postgresql://relocateiq:relocateiq@localhost:5432/relocateiq")
DATA_DIR = Path(env("DATA_DIR", str(Path(__file__).resolve().parents[2] / "data")))
RAW_DIR = DATA_DIR / "raw"
PUBLIC_DIR = DATA_DIR / "public"
POLICIES_CSV = DATA_DIR / "state_policies.csv"

ACS_YEAR = env("ACS_YEAR", "2024")
GEO_YEAR = env("GEO_YEAR", "2024")
CBSA_YEAR = env("CBSA_YEAR", "2023")

ACS_SF_BASE = env(
    "ACS_SF_BASE",
    f"https://www2.census.gov/programs-surveys/acs/summary_file/{ACS_YEAR}/table-based-SF/data/5YRData",
)
GEO_COUNTY_URL = env(
    "GEO_COUNTY_URL",
    f"https://www2.census.gov/geo/tiger/GENZ{GEO_YEAR}/shp/cb_{GEO_YEAR}_us_county_20m.zip",
)
GEO_STATE_URL = env(
    "GEO_STATE_URL",
    f"https://www2.census.gov/geo/tiger/GENZ{GEO_YEAR}/shp/cb_{GEO_YEAR}_us_state_20m.zip",
)
CBSA_URL = env(
    "CBSA_URL",
    "https://www2.census.gov/programs-surveys/metro-micro/geographies/reference-files/"
    f"{CBSA_YEAR}/delineation-files/list1_{CBSA_YEAR}.xlsx",
)
BEA_MSA_RPP_URL = env("BEA_MSA_RPP_URL", "https://apps.bea.gov/regional/zip/MARPP.zip")
BEA_PORTION_RPP_URL = env("BEA_PORTION_RPP_URL", "https://apps.bea.gov/regional/zip/PARPP.zip")
BEA_STATE_RPP_URL = env("BEA_STATE_RPP_URL", "https://apps.bea.gov/regional/zip/SARPP.zip")
RPP_YEAR = env("RPP_YEAR", "")  # blank = latest column in the file

ELECTION_YEAR = env("ELECTION_YEAR", "2024")
# Drop MIT's countypres_2000-2024 CSV/TAB here to use it instead of ELECTION_CSV_URL.
# (Harvard Dataverse requires a guestbook form, so it can't be fetched unattended.)
ELECTION_MIT_FILE = Path(env("ELECTION_MIT_FILE", str(RAW_DIR / "countypres_2000-2024.tab")))
ELECTION_CSV_URL = env(
    "ELECTION_CSV_URL",
    "https://raw.githubusercontent.com/tonmcg/US_County_Level_Election_Results_08-24/master/"
    "2024_US_County_Level_Presidential_Results.csv",
)

QCEW_YEAR = env("QCEW_YEAR", "2025")
QCEW_BASE = env("QCEW_BASE", "https://data.bls.gov/cew/data/api")
JOBS_ENABLED = env("JOBS_ENABLED", "true").lower() == "true"

LIFESTYLE_ENABLED = env("LIFESTYLE_ENABLED", "true").lower() == "true"
CLIMDIV_BASE = env("CLIMDIV_BASE", "https://www.ncei.noaa.gov/monitoring-content/data/us/climdiv/monthly/current")
CLIMDIV_VERSION = env("CLIMDIV_VERSION", "")  # blank = newest file listed in CLIMDIV_BASE
NORMALS_START, NORMALS_END = int(env("NORMALS_START", "1991")), int(env("NORMALS_END", "2020"))
WALKABILITY_URL = env("WALKABILITY_URL", "https://edg.epa.gov/EPADataCommons/public/OA/WalkabilityIndex.zip")
GAZETTEER_URL = env(
    "GAZETTEER_URL",
    f"https://www2.census.gov/geo/docs/maps-data/data/gazetteer/{GEO_YEAR}_Gazetteer/{GEO_YEAR}_Gaz_counties_national.zip",
)
NASA_POWER_URL = env("NASA_POWER_URL", "https://power.larc.nasa.gov/api/temporal/climatology/point")

ZILLOW_ENABLED = env("ZILLOW_ENABLED", "true").lower() == "true"
ZILLOW_URL = env(
    "ZILLOW_URL",
    "https://files.zillowstatic.com/research/public_csvs/zhvi/"
    "County_zhvi_uc_sfrcondo_tier_0.33_0.67_sm_sa_month.csv",
)

# Territories are out of scope (no presidential returns, no state policy rows).
EXCLUDED_STATE_FIPS = {"60", "66", "69", "72", "78"}
FORCE_DOWNLOAD = env("FORCE_DOWNLOAD", "false").lower() == "true"
