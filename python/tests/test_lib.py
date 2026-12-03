import json
from pathlib import Path

import pytest

import dagr_charts_lib as lib

FIXTURE = json.loads((Path(lib.__file__).parent / "data" / "severity.json").read_text())
EXAMPLES = sorted((Path(__file__).resolve().parents[2] / "examples" / "charts").glob("*.json"))


@pytest.mark.parametrize("raw,level", FIXTURE["cases"])
def test_severity_matches_ts(raw, level):
    assert lib.normalize_severity(raw) == level


@pytest.mark.parametrize("raw,mapping,level", FIXTURE["mapped"])
def test_severity_map(raw, mapping, level):
    assert lib.normalize_severity(raw, mapping) == level


def test_catalogue_lookups():
    assert "chart.flow" in lib.widget_families()
    assert lib.filter_families() == {"filter.select", "filter.dateRange", "filter.orgUnit"}
    assert lib.ratio_families() == {"kpi", "chart.bar", "chart.heatmap", "chart.scatter"}
    assert lib.encoding_roles()["table.events"]["message"] == {"dimension", "id"}
    assert lib.required_encoding()["table.events"] == [("time", "x"), ("severity",), ("message", "label")]
    assert lib.widget_entry("chart.flow@1")["chartKind"] == "process"


def test_tokens():
    t = lib.load_tokens()
    assert t["light"]["1"].startswith("#") and set(t["light"]) <= set(t["dark"])


@pytest.mark.skipif(not EXAMPLES, reason="examples/ not next to the package (installed wheel)")
@pytest.mark.parametrize("path", EXAMPLES, ids=lambda p: p.name)
def test_examples_valid(path):
    assert lib.validate_chart_spec(json.loads(path.read_text())) == []
