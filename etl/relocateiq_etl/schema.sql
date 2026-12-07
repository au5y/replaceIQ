CREATE TABLE IF NOT EXISTS states (
    state_fips           CHAR(2) PRIMARY KEY,
    state_name           TEXT NOT NULL,
    state_abbr           CHAR(2) NOT NULL,
    abortion_status      TEXT NOT NULL CHECK (abortion_status IN ('protected', 'legal', 'restricted', 'banned')),
    abortion_detail      TEXT,
    gun_law_tier         TEXT NOT NULL CHECK (gun_law_tier IN ('strict', 'moderate', 'permissive')),
    permitless_carry     BOOLEAN NOT NULL,
    age_verification_law BOOLEAN NOT NULL,
    rpp_state            DOUBLE PRECISION,
    notes                TEXT
);

CREATE TABLE IF NOT EXISTS counties (
    geo_id                  CHAR(5) PRIMARY KEY,
    state_fips              CHAR(2) NOT NULL REFERENCES states(state_fips),
    county_name             TEXT NOT NULL,
    population              INTEGER,
    median_home_value       INTEGER,
    median_household_income INTEGER,
    median_age              DOUBLE PRECISION,
    zhvi_home_value         INTEGER,
    rpp                     DOUBLE PRECISION,
    rpp_area                TEXT,
    dem_pct                 DOUBLE PRECISION,
    rep_pct                 DOUBLE PRECISION,
    margin_rep              DOUBLE PRECISION,
    election_note           TEXT
);
CREATE INDEX IF NOT EXISTS counties_state_idx ON counties(state_fips);

-- Pre-computed 0..1 scores for monotonic metrics (1 = best). Target-based metrics
-- (age, politics) depend on the user's target and are scored per request.
CREATE TABLE IF NOT EXISTS county_scores_normalized (
    geo_id              CHAR(5) PRIMARY KEY REFERENCES counties(geo_id) ON DELETE CASCADE,
    price_to_income     DOUBLE PRECISION,
    norm_affordability  DOUBLE PRECISION,
    norm_cost_of_living DOUBLE PRECISION
);

CREATE TABLE IF NOT EXISTS data_sources (
    key       TEXT PRIMARY KEY,
    name      TEXT NOT NULL,
    url       TEXT,
    vintage   TEXT,
    loaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
