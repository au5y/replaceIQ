"""Pure scoring functions. No I/O, so they're trivially testable."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

from pydantic import BaseModel, Field

AbortionStatus = Literal["protected", "legal", "restricted", "banned"]
GunTier = Literal["strict", "moderate", "permissive"]
TriState = Literal["any", "yes", "no"]
Lean = Literal["red", "blue", "purple"]
JobMeasure = Literal["count", "concentration", "pay"]
INDUSTRIES = ("healthcare", "tech", "education", "manufacturing", "finance", "government",
              "construction", "energy", "hospitality", "retail", "logistics")
Industry = Literal["healthcare", "tech", "education", "manufacturing", "finance", "government",
                   "construction", "energy", "hospitality", "retail", "logistics"]

METRICS = ("affordability", "cost_of_living", "age", "politics", "jobs",
           "walkability", "transit", "climate", "sunshine", "water")

# Politics thresholds (fraction of total vote; 0.20 = 20-point margin).
LEAN_THRESHOLD = 0.20   # red/blue: margin at or beyond this scores 1.0
LEAN_FALLOFF = 0.40     # ...decaying to 0 this far short of the threshold
PURPLE_FALLOFF = 0.25   # purple: 1.0 at a tied vote, 0 at +/- this margin


class Weights(BaseModel):
    affordability: float = Field(5, ge=0, le=10)
    cost_of_living: float = Field(5, ge=0, le=10)
    age: float = Field(0, ge=0, le=10)
    politics: float = Field(0, ge=0, le=10)
    jobs: float = Field(0, ge=0, le=10)
    walkability: float = Field(0, ge=0, le=10)
    transit: float = Field(0, ge=0, le=10)
    climate: float = Field(0, ge=0, le=10)
    sunshine: float = Field(0, ge=0, le=10)
    water: float = Field(0, ge=0, le=10)


class Targets(BaseModel):
    age: float = Field(38, ge=18, le=80)
    age_tolerance: float = Field(10, gt=0, le=40)
    lean: Lean = "purple"
    summer_high: float = Field(85, ge=50, le=110)   # avg Jun-Aug daily high, deg F
    winter_low: float = Field(30, ge=-20, le=70)    # avg Dec-Feb daily low, deg F
    climate_tolerance: float = Field(10, gt=0, le=40)


class Dealbreakers(BaseModel):
    abortion_status: list[AbortionStatus] = Field(default_factory=lambda: ["protected", "legal", "restricted", "banned"])
    gun_law_tier: list[GunTier] = Field(default_factory=lambda: ["strict", "moderate", "permissive"])
    permitless_carry: TriState = "any"
    age_verification_law: TriState = "any"


class Jobs(BaseModel):
    industries: list[Industry] = Field(default_factory=list)
    measure: JobMeasure = "count"
    remote: bool = False


class Preferences(BaseModel):
    weights: Weights = Field(default_factory=Weights)
    targets: Targets = Field(default_factory=Targets)
    jobs: Jobs = Field(default_factory=Jobs)
    dealbreakers: Dealbreakers = Field(default_factory=Dealbreakers)


@dataclass(frozen=True)
class County:
    geo_id: str
    county_name: str
    state_abbr: str
    abortion_status: str
    gun_law_tier: str
    permitless_carry: bool
    age_verification_law: bool
    median_age: float | None
    margin_rep: float | None
    norm_affordability: float | None
    norm_cost_of_living: float | None
    norm_walkability: float | None = None
    norm_transit: float | None = None
    norm_sunshine: float | None = None
    norm_water: float | None = None
    summer_high_f: float | None = None
    winter_low_f: float | None = None
    # industry -> {"count": 0..1, "concentration": 0..1, "pay": 0..1} (values may be None)
    jobs: dict[str, dict[str, float | None]] = field(default_factory=dict, compare=False, hash=False)


def clamp01(x: float) -> float:
    return 0.0 if x < 0 else 1.0 if x > 1 else x


def age_score(age: float | None, t: Targets) -> float | None:
    if age is None:
        return None
    return clamp01(1 - abs(age - t.age) / t.age_tolerance)


def politics_score(margin_rep: float | None, lean: Lean) -> float | None:
    if margin_rep is None:
        return None
    if lean == "purple":
        return clamp01(1 - abs(margin_rep) / PURPLE_FALLOFF)
    m = margin_rep if lean == "red" else -margin_rep
    return clamp01(1 - (LEAN_THRESHOLD - m) / LEAN_FALLOFF)


def climate_score(summer_high: float | None, winter_low: float | None, t: Targets) -> float | None:
    """Mean closeness of summer highs and winter lows to their targets; 0 at +/- tolerance."""
    parts = [clamp01(1 - abs(v - target) / t.climate_tolerance)
             for v, target in ((summer_high, t.summer_high), (winter_low, t.winter_low)) if v is not None]
    return sum(parts) / len(parts) if parts else None


def jobs_score(jobs: dict[str, dict[str, float | None]], j: Jobs) -> float | None:
    """Mean of the chosen measure's percentile across the chosen industries. None = not scored.

    No published BLS figure (suppressed: very few employers) scores 0, so a county can't
    rank high on jobs by having no job data.
    """
    if j.remote or not j.industries:
        return None
    vals = [jobs.get(ind, {}).get(j.measure) or 0.0 for ind in j.industries]
    return sum(vals) / len(vals)


def _tri(value: bool, rule: TriState) -> bool:
    return rule == "any" or (rule == "yes") == value


def passes(c: County, d: Dealbreakers) -> bool:
    return (
        c.abortion_status in d.abortion_status
        and c.gun_law_tier in d.gun_law_tier
        and _tri(c.permitless_carry, d.permitless_carry)
        and _tri(c.age_verification_law, d.age_verification_law)
    )


def components(c: County, p: Preferences) -> dict[str, float | None]:
    return {
        "affordability": c.norm_affordability,
        "cost_of_living": c.norm_cost_of_living,
        "age": age_score(c.median_age, p.targets),
        "politics": politics_score(c.margin_rep, p.targets.lean),
        "jobs": jobs_score(c.jobs, p.jobs),
        "walkability": c.norm_walkability,
        "transit": c.norm_transit,
        "climate": climate_score(c.summer_high_f, c.winter_low_f, p.targets),
        "sunshine": c.norm_sunshine,
        "water": c.norm_water,
    }


def weighted(comps: dict[str, float | None], w: Weights) -> float:
    """sum(W*S)/sum(W) * 100 over metrics that have data. All-zero weights -> 100 (nothing to prefer)."""
    num = den = 0.0
    for k, s in comps.items():
        wi = getattr(w, k)
        if wi > 0 and s is not None:
            num += wi * s
            den += wi
    return 100.0 if den == 0 else round(num / den * 100, 1)


def score_all(counties: list[County], p: Preferences) -> dict[str, float | None]:
    """geo_id -> 0..100 match, or None if excluded by a dealbreaker."""
    return {
        c.geo_id: weighted(components(c, p), p.weights) if passes(c, p.dealbreakers) else None
        for c in counties
    }
