from __future__ import annotations

import os
import time
from threading import Lock

from fastapi import FastAPI, HTTPException
from sqlalchemy import create_engine, text

from collections import defaultdict

from .scoring import County, Preferences, components, passes, score_all, weighted

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://relocateiq:relocateiq@localhost:5432/relocateiq")
CACHE_TTL = float(os.environ.get("CACHE_TTL_SECONDS", "600"))
TOP_N = int(os.environ.get("TOP_N", "50"))

engine = create_engine(DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1), pool_pre_ping=True)
app = FastAPI(title="RelocateIQ API", root_path=os.environ.get("ROOT_PATH", ""))

_cache: dict = {"at": 0.0, "counties": [], "by_id": {}}
_lock = Lock()

COUNTY_SQL = text("""
    SELECT c.geo_id, c.county_name, s.state_abbr, s.abortion_status, s.gun_law_tier,
           s.permitless_carry, s.age_verification_law, c.median_age, c.margin_rep,
           n.norm_affordability, n.norm_cost_of_living,
           l.norm_walkability, l.norm_transit, l.norm_sunshine, l.norm_water, l.summer_high_f, l.winter_low_f
    FROM counties c
    JOIN states s USING (state_fips)
    LEFT JOIN county_scores_normalized n USING (geo_id)
    LEFT JOIN county_lifestyle l USING (geo_id)
""")


JOBS_SQL = text("SELECT geo_id, industry, norm_count, norm_concentration, norm_pay FROM county_jobs")


def counties() -> tuple[list[County], dict[str, County]]:
    """~3k rows held in memory; scoring them in Python takes a few ms."""
    with _lock:
        if time.monotonic() - _cache["at"] > CACHE_TTL or not _cache["counties"]:
            with engine.connect() as conn:
                jobs: dict[str, dict] = defaultdict(dict)
                for r in conn.execute(JOBS_SQL):
                    jobs[r.geo_id][r.industry] = {"count": r.norm_count, "concentration": r.norm_concentration,
                                                  "pay": r.norm_pay}
                rows = [County(**r._mapping, jobs=jobs.get(r.geo_id, {})) for r in conn.execute(COUNTY_SQL)]
            _cache.update(at=time.monotonic(), counties=rows, by_id={c.geo_id: c for c in rows})
        return _cache["counties"], _cache["by_id"]


@app.get("/api/health")
def health():
    with engine.connect() as conn:
        n = conn.execute(text("SELECT count(*) FROM counties")).scalar_one()
    return {"ok": True, "counties": n}


@app.get("/api/meta")
def meta():
    with engine.connect() as conn:
        sources = [dict(r._mapping) for r in conn.execute(
            text("SELECT key, name, url, vintage, loaded_at FROM data_sources ORDER BY key"))]
        states = [dict(r._mapping) for r in conn.execute(text(
            "SELECT state_fips, state_abbr, state_name, abortion_status, gun_law_tier, permitless_carry, "
            "age_verification_law FROM states ORDER BY state_name"))]
        industries = [dict(r._mapping) for r in conn.execute(text("SELECT id, label, naics FROM industries"))]
    return {"sources": sources, "states": states, "industries": industries}


@app.post("/api/score")
def score(prefs: Preferences):
    rows, by_id = counties()
    scores = score_all(rows, prefs)
    eligible = sorted(((s, g) for g, s in scores.items() if s is not None), key=lambda t: (-t[0], t[1]))
    top = []
    for s, g in eligible[:TOP_N]:
        c = by_id[g]
        top.append({"geo_id": g, "name": c.county_name, "state": c.state_abbr, "score": s,
                    "components": components(c, prefs)})
    return {
        "scores": {g: s for g, s in scores.items() if s is not None},
        "top": top,
        "eligible": len(eligible),
        "excluded": len(scores) - len(eligible),
    }


@app.get("/api/county/{geo_id}")
def county(geo_id: str):
    with engine.connect() as conn:
        row = conn.execute(text("""
            SELECT c.*, n.price_to_income, n.norm_affordability, n.norm_cost_of_living,
                   l.walk_index, l.transit_stop_access_pct, l.transit_commute_pct, l.walk_bike_commute_pct,
                   l.work_from_home_pct, l.summer_high_f, l.winter_low_f, l.annual_precip_in, l.sunny_pct,
                   l.water_pct, l.norm_walkability, l.norm_transit, l.norm_sunshine, l.norm_water,
                   s.state_name, s.state_abbr, s.abortion_status, s.abortion_detail, s.gun_law_tier,
                   s.permitless_carry, s.age_verification_law, s.rpp_state, s.notes AS policy_notes
            FROM counties c JOIN states s USING (state_fips)
            LEFT JOIN county_scores_normalized n USING (geo_id)
            LEFT JOIN county_lifestyle l USING (geo_id)
            WHERE c.geo_id = :g"""), {"g": geo_id}).first()
        if row is None:
            raise HTTPException(404, "county not found")
        jobs = [dict(r._mapping) for r in conn.execute(text("""
            SELECT j.industry, i.label, j.jobs, j.weekly_wage, j.pct_chg_1yr, j.lq, j.metro_jobs,
                   j.partial, j.suppressed
            FROM county_jobs j JOIN industries i ON i.id = j.industry
            WHERE j.geo_id = :g ORDER BY i.label"""), {"g": geo_id})]
    return {**row._mapping, "jobs": jobs}


@app.post("/api/county/{geo_id}/breakdown")
def breakdown(geo_id: str, prefs: Preferences):
    _, by_id = counties()
    c = by_id.get(geo_id)
    if c is None:
        raise HTTPException(404, "county not found")
    comps = components(c, prefs)
    eligible = passes(c, prefs.dealbreakers)
    return {
        "geo_id": geo_id,
        "eligible": eligible,
        "score": weighted(comps, prefs.weights) if eligible else None,
        "components": comps,
        "weights": prefs.weights.model_dump(),
    }
