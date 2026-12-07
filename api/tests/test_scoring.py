import pytest

from app.scoring import (
    County, Dealbreakers, Preferences, Targets, Weights,
    age_score, politics_score, score_all, weighted,
)


def county(**kw) -> County:
    base = dict(geo_id="00001", county_name="Test County", state_abbr="TS", abortion_status="legal",
                gun_law_tier="moderate", permitless_carry=False, age_verification_law=False,
                median_age=38.0, margin_rep=0.0, norm_affordability=0.5, norm_cost_of_living=0.5)
    base.update(kw)
    return County(**base)


def test_all_zero_weights_no_division_error():
    w = Weights(affordability=0, cost_of_living=0, age=0, politics=0)
    assert weighted({"affordability": 0.2, "cost_of_living": 0.9, "age": None, "politics": 1}, w) == 100.0


def test_weighted_average_is_0_to_100():
    w = Weights(affordability=10, cost_of_living=0, age=0, politics=0)
    assert weighted({"affordability": 0.25, "cost_of_living": 1, "age": 1, "politics": 1}, w) == 25.0
    w = Weights(affordability=3, cost_of_living=1, age=0, politics=0)
    assert weighted({"affordability": 1, "cost_of_living": 0, "age": 0, "politics": 0}, w) == 75.0


def test_missing_component_is_skipped_not_zeroed():
    w = Weights(affordability=5, cost_of_living=5, age=0, politics=0)
    assert weighted({"affordability": None, "cost_of_living": 0.8, "age": None, "politics": None}, w) == 80.0


def test_all_weighted_components_missing():
    w = Weights(affordability=5, cost_of_living=0, age=0, politics=0)
    assert weighted({"affordability": None, "cost_of_living": 1, "age": 1, "politics": 1}, w) == 100.0


@pytest.mark.parametrize("age,expected", [(35, 1.0), (40, 0.5), (30, 0.5), (60, 0.0), (None, None)])
def test_age_linear_decay(age, expected):
    assert age_score(age, Targets(age=35, age_tolerance=10)) == expected


@pytest.mark.parametrize("margin,lean,expected", [
    (0.50, "red", 1.0), (0.20, "red", 1.0), (0.0, "red", 0.5), (-0.20, "red", 0.0), (-0.60, "red", 0.0),
    (-0.50, "blue", 1.0), (0.0, "blue", 0.5), (0.20, "blue", 0.0),
    (0.0, "purple", 1.0), (0.125, "purple", 0.5), (-0.30, "purple", 0.0),
])
def test_politics(margin, lean, expected):
    assert politics_score(margin, lean) == pytest.approx(expected)


def test_dealbreakers_exclude():
    cs = [
        county(geo_id="A", abortion_status="banned"),
        county(geo_id="B", abortion_status="protected", age_verification_law=True),
        county(geo_id="C", abortion_status="protected", permitless_carry=True),
    ]
    p = Preferences(dealbreakers=Dealbreakers(abortion_status=["protected", "legal"], age_verification_law="no"))
    out = score_all(cs, p)
    assert out["A"] is None and out["B"] is None and out["C"] is not None

    p = Preferences(dealbreakers=Dealbreakers(permitless_carry="yes"))
    out = score_all(cs, p)
    assert out["C"] is not None and out["A"] is None


def test_empty_allowed_list_excludes_everything():
    p = Preferences(dealbreakers=Dealbreakers(gun_law_tier=[]))
    assert all(v is None for v in score_all([county()], p).values())


from app.scoring import Jobs, components, jobs_score  # noqa: E402

JOBS = {
    "healthcare": {"count": 0.8, "concentration": 0.4, "pay": None},
    "tech": {"count": 0.2, "concentration": None, "pay": 0.6},
}


def test_jobs_average_of_selected_industries():
    assert jobs_score(JOBS, Jobs(industries=["healthcare", "tech"])) == pytest.approx(0.5)


def test_jobs_missing_values_score_zero():
    assert jobs_score(JOBS, Jobs(industries=["healthcare", "tech"], measure="concentration")) == pytest.approx(0.2)
    assert jobs_score(JOBS, Jobs(industries=["healthcare"], measure="pay")) == 0.0
    assert jobs_score({}, Jobs(industries=["energy"])) == 0.0


def test_jobs_not_scored_when_remote_or_no_industries():
    assert jobs_score(JOBS, Jobs(industries=["healthcare"], remote=True)) is None
    assert jobs_score(JOBS, Jobs()) is None


def test_jobs_weight_flows_into_total():
    c = county(jobs=JOBS)
    p = Preferences(weights=Weights(affordability=0, cost_of_living=0, jobs=10),
                    jobs=Jobs(industries=["healthcare"]))
    assert components(c, p)["jobs"] == 0.8
    assert score_all([c], p)["00001"] == 80.0


def test_unknown_industry_rejected():
    with pytest.raises(ValueError):
        Jobs(industries=["astronaut"])


# ---------------------------------------------------------------- lifestyle & climate

from app.scoring import climate_score  # noqa: E402


@pytest.mark.parametrize("hi,lo,expected", [
    (85, 30, 1.0),      # both on target
    (95, 30, 0.5),      # summer 10F off (0), winter on (1)
    (90, 35, 0.5),      # each 5F off
    (None, 30, 1.0),    # only winter known
    (None, None, None),
])
def test_climate_closeness(hi, lo, expected):
    assert climate_score(hi, lo, Targets()) == pytest.approx(expected) if expected is not None \
        else climate_score(hi, lo, Targets()) is None


def test_lifestyle_components_flow_into_total():
    c = county(norm_walkability=0.9, norm_transit=0.7, norm_sunshine=0.2, norm_water=None,
               summer_high_f=85.0, winter_low_f=30.0)
    w = Weights(affordability=0, cost_of_living=0, walkability=10, transit=10, climate=10, sunshine=10, water=10)
    comps = components(c, Preferences(weights=w))
    assert comps["climate"] == 1.0 and comps["water"] is None
    # water missing -> skipped; (0.9 + 0.7 + 1.0 + 0.2) / 4
    assert score_all([c], Preferences(weights=w))["00001"] == 70.0


def test_lifestyle_defaults_off():
    c = county(norm_walkability=0.0, summer_high_f=120.0)
    assert score_all([c], Preferences())["00001"] == 50.0
