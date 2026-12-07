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

The first ETL run downloads about 110 MB into `data/raw/` (cached afterward). Set `FORCE_DOWNLOAD=true` to refresh.

## Data sources

| Domain | Source | Granularity | Notes |
|---|---|---|---|
| Home value, median age, population, income | ACS 5-year table-based summary files | County | No API key needed |
| Cost of living | BEA Regional Price Parities | Metro area / state non-metro portion | Mapped to counties via OMB CBSA delineations |
| Political lean | 2024 county presidential returns | County | Default: tonmcg GitHub CSV; MIT file used if present (see below) |
| Current home value | Zillow ZHVI | County | Display only, not scored |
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
3. `score = Σ(wᵢ·sᵢ) / Σwᵢ × 100`, skipping zero weights and missing data. All-zero weights → 100.

Constants are in `api/app/scoring.py`.

## Maintaining state policies

Edit `data/state_policies.csv`, then rerun the ETL. Allowed values:

- `abortion_status`: `protected`, `legal`, `restricted`, `banned`
- `gun_law_tier`: `strict`, `moderate`, `permissive`
- `permitless_carry`, `age_verification_law`: `true` / `false`

Rows with a `notes` value are flagged for verification in the UI.

## Sharing

Every change is written to the URL (e.g. `?aff=8&col=5&pol=6&lean=blue&ab=protected,legal`). The Share button copies it.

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

See `.env.example`. The API reads `DATABASE_URL`, `CACHE_TTL_SECONDS`, `TOP_N`. The ETL also reads `ACS_YEAR`, `GEO_YEAR`, `CBSA_YEAR`, `ELECTION_YEAR`, `ZILLOW_ENABLED`, `FORCE_DOWNLOAD`, and per-source URL overrides in `etl/relocateiq_etl/config.py`.

After rerunning the ETL, the API picks up new data within `CACHE_TTL_SECONDS`, or immediately with `docker compose restart api`.
