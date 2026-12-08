# RelocateIQ

Score every U.S. county against your own priorities and dealbreakers.

## Stack

| Service | Tech | Role |
|---|---|---|
| `db` | PostgreSQL 17 | `states`, `counties`, `county_scores_normalized`, `data_sources` |
| `etl` | Python, pandas | One-shot job: download sources, normalize to FIPS, load DB, write map GeoJSON |
| `api` | FastAPI + SQLAlchemy | `POST /api/score`, `GET /api/county/{geo_id}`, `POST /api/county/{geo_id}/breakdown`, `GET /api/meta` |
| `web` | React + TS + Vite + Tailwind + MapLibre GL, served by nginx | UI; proxies `/api`, serves `/data/*.geojson` |

## Quick start

```bash
cp .env.example .env
```

```bash
docker compose up -d db
```

```bash
docker compose --profile etl run --rm etl
```

```bash
docker compose up -d --build
```

Open `http://localhost:8080` (or `WEB_PORT`).

The first ETL run downloads about 575 MB (425 MB of it is the EPA walkability geodatabase) into `data/raw/` (cached afterward). Set `FORCE_DOWNLOAD=true` to refresh.

## Data sources

| Domain | Source | Granularity | Notes |
|---|---|---|---|
| Home value, median age, population, income | ACS 5-year table-based summary files | County | No API key needed |
| Cost of living | BEA Regional Price Parities | Metro area / state non-metro portion | Mapped to counties via OMB CBSA delineations |
| Political lean | 2024 county presidential returns | County | Default: tonmcg GitHub CSV; MIT file used if present (see below) |
| Current home value | Zillow ZHVI | County | Display only, not scored |
| Jobs by industry | BLS QCEW annual averages (`data.bls.gov` open-data CSVs) | County | 11 industries; jobs, pay, 1-yr change, concentration |
| Walkability, transit stop access | EPA National Walkability Index (Smart Location Database, 2021) | Block group → county, population-weighted | 2010 block groups |
| Commute mode | ACS B08301 | County | Transit, walk/bike, work from home |
| Climate | NOAA nClimDiv county normals, 1991–2020 | County | Summer high, winter low, precipitation |
| Sunshine | NASA POWER climatology (cloud amount) | 0.5° grid at each county's interior point | Cached in `data/raw/nasa_power_cloud.json` |
| Water area | Census Gazetteer | County | Share of total area |
| Map | Census cartographic boundaries 1:20M | County / state | Converted to GeoJSON by the ETL |
| State policy | `data/state_policies.csv` | State | Hand-maintained |

### Using MIT Election Lab data

Harvard Dataverse requires a guestbook form, so it can't be fetched unattended. Download `countypres_2000-2024` from https://doi.org/10.7910/DVN/VOQCHQ, save it as `data/raw/countypres_2000-2024.tab` (or set `ELECTION_MIT_FILE`), and rerun the ETL.

### Geography edge cases

- Connecticut: 9 planning regions (091xx) everywhere; all sources used already publish on them.
- Alaska: returns are by house district; every borough gets the statewide result.
- DC: ward-level returns collapse to `11001`.
- Kalawao County, HI (`15005`): uses Maui County's result.
- Puerto Rico and territories are excluded.

## Scoring

1. Dealbreakers drop counties whose state fails any selected rule.
2. Factor scores, 0–1:
   - Affordability: percentile rank of median home value ÷ median household income (inverted)
   - Cost of living: percentile rank of RPP (inverted)
   - Median age: `1 - |age - target| / tolerance`, clamped
   - Political lean: red/blue = 1 at ≥20-pt margin for that side, 0 at 20 pts the other way; swing = 1 at tie, 0 at ±25
   - Walkability, sunshine, lakes & coast: percentile rank of the raw value
   - Public transit: mean of percentile ranks of stop access and transit commute share
   - Climate: mean of `1 - |summer high - target| / tolerance` and the same for winter low, clamped
   - Job market: for each chosen industry, the percentile rank of job count, concentration (local share ÷ U.S. share) or average weekly pay; averaged across chosen industries. Industries BLS suppresses for a county score 0. Not scored when "I work remotely" is ticked or no industry is chosen.
3. `score = Σ(wᵢ·sᵢ) / Σwᵢ × 100`, skipping zero weights and missing data. All-zero weights → 100.

Constants are in `api/app/scoring.py`.

## Maintaining state policies

Edit `data/state_policies.csv`, then rerun the ETL. Allowed values:

- `abortion_status`: `protected`, `legal`, `restricted`, `banned`
- `gun_law_tier`: `strict`, `moderate`, `permissive`
- `permitless_carry`, `age_verification_law`: `true` / `false`

Rows with a `notes` value are flagged for verification in the UI.

## Where you can work (jobs)

The ETL downloads one QCEW CSV per NAICS sector (about 40 MB total) and stores `county_jobs` rows for every county × industry:

| Industry | NAICS |
|---|---|
| Healthcare | 62 |
| Tech & professional | 51 + 54 |
| Education | 611 (public and private) |
| Manufacturing | 31–33 |
| Finance & insurance | 52 |
| Government | All federal, state and local ownership |
| Construction | 23 |
| Energy & utilities | 21 + 22 |
| Hospitality & food | 72 |
| Retail | 44–45 |
| Transportation & logistics | 48–49 |

- Ownerships (federal, state, local, private) are summed; withheld pieces are left out and the row is flagged `partial` (shown as "≥").
- A county where every piece is withheld is `suppressed`.
- Metro-area jobs are the sum of the area's counties (QCEW sector files have no metro rows).
- Jobs are counted where people work, not where they live.

Set `JOBS_ENABLED=false` to skip it, or `QCEW_YEAR` to change the vintage.

## Lifestyle & climate

`etl/relocateiq_etl/lifestyle.py` builds `county_lifestyle`:

- Walk index and transit stop access (residents within 402 m of a stop) from the EPA geodatabase, read with `pyogrio`, population-weighted per county.
- Summer high = mean of June–August daily highs; winter low = mean of December–February daily lows; both averaged over `NORMALS_START`–`NORMALS_END`.
- Sunshine = 100 − annual cloud amount from NASA POWER, queried once per 0.5° grid cell.
- Counties renamed or split since 2010 and Connecticut planning regions borrow the overlapping legacy county's values. nClimDiv files DC under Maryland (code 511); the ETL maps it to 11001.

Set `LIFESTYLE_ENABLED=false` to skip it. Terrain and public land for hiking are planned next.

## Theme and help

- Light / Dark / System switch in the header. System follows the OS setting live; the choice is saved in `localStorage` (`riq-theme`) and applied before first paint, so there is no flash.
- Colors are CSS variables in `web/src/index.css`, exposed to Tailwind as `bg-surface`, `text-muted`, `border-line`, etc. The map uses its own light and dark ramps (`MAP_COLORS` in `web/src/format.ts`).
- First-visit quiz (8 questions, `web/src/components/Quiz.tsx`) sets the initial sliders, industries and dealbreakers; the answer-to-settings mapping is `quizToPrefs` in `web/src/quiz.ts`. It is skipped when the page opens from a shared link, and can be retaken from Help.
- Help drawer (header) with a getting-started guide, terms and a link to Methodology.
- A 6-step spotlight tour (`web/src/components/Tour.tsx`), offered in a first-visit tip on the map.

## Phones and tablets

Below 1024px the three desktop columns become three tabs in a bottom bar: Preferences, Map and Matches. The map fills the screen with a card for the #1 match. Preferences shows one step at a time with a pinned "Show matches" button. County details and the quiz open as full-height bottom sheets with their buttons pinned. The theme switch moves into Help. Desktop is unchanged.

## Sharing

Every change is written to the URL (e.g. `?aff=8&col=5&pol=6&lean=blue&job=7&ind=healthcare,tech&ab=protected,legal`). The Share button copies it.

## Development

```bash
cd api && pip install -r requirements-dev.txt && pytest
```

```bash
cd api && uvicorn app.main:app --reload
```

```bash
cd web && npm install && npm run dev
```

The Vite dev server proxies `/api` to `localhost:8000` and serves map files from `data/public` via the `web/public/data` symlink.

## Environment variables

See `.env.example`. The API reads `DATABASE_URL`, `CACHE_TTL_SECONDS`, `TOP_N`. The ETL also reads `ACS_YEAR`, `GEO_YEAR`, `CBSA_YEAR`, `ELECTION_YEAR`, `ZILLOW_ENABLED`, `JOBS_ENABLED`, `QCEW_YEAR`, `LIFESTYLE_ENABLED`, `NORMALS_START`, `NORMALS_END`, `FORCE_DOWNLOAD`, and per-source URL overrides in `etl/relocateiq_etl/config.py`.

After rerunning the ETL, the API picks up new data within `CACHE_TTL_SECONDS`, or immediately with `docker compose restart api`.
