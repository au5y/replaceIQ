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
