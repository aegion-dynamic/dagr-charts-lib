"""DAGR chart kit for Python services.

The same catalogue, tokens and schemas the TypeScript package (@dagr/charts-lib) ships, so a
Python validator or a matplotlib exporter reads exactly what the frontend does.
"""
from __future__ import annotations

import json
import re
from functools import lru_cache
from importlib import resources
from typing import Any, Mapping, Optional

__all__ = [
    "SEVERITY_LEVELS",
    "load_catalogue",
    "widget_entry",
    "widget_families",
    "filter_families",
    "ratio_families",
    "data_families",
    "encoding_roles",
    "required_encoding",
    "load_tokens",
    "chart_spec_schema",
    "catalogue_schema",
    "validate_chart_spec",
    "normalize_severity",
]


@lru_cache(maxsize=None)
def _data(name: str) -> Any:
    return json.loads(resources.files(__package__).joinpath("data", name).read_text(encoding="utf-8"))


def load_catalogue() -> dict[str, Any]:
    """The dashboard widget catalogue (catalogue.json)."""
    return _data("catalogue.json")


def widget_entry(type_or_family: str) -> Optional[dict[str, Any]]:
    """`chart.flow@1` or `chart.flow` -> its catalogue entry."""
    family = type_or_family.split("@")[0]
    return next((w for w in load_catalogue()["widgets"] if w["family"] == family), None)


def widget_families() -> set[str]:
    return {w["family"] for w in load_catalogue()["widgets"]}


def _flag(flag: str) -> set[str]:
    return {w["family"] for w in load_catalogue()["widgets"] if w["validation"].get(flag)}


def filter_families() -> set[str]:
    return _flag("filter")


def ratio_families() -> set[str]:
    return _flag("ratio")


def data_families() -> set[str]:
    return _flag("needsData")


def encoding_roles() -> dict[str, dict[str, set[str]]]:
    """family -> channel -> accepted column roles."""
    return {
        w["family"]: {ch: set(roles) for ch, roles in w["validation"]["encodingRoles"].items()}
        for w in load_catalogue()["widgets"]
        if w["validation"].get("encodingRoles")
    }


def required_encoding() -> dict[str, list[tuple[str, ...]]]:
    """family -> channels it needs (one of each tuple)."""
    return {
        w["family"]: [tuple(alts) for alts in w["validation"]["requiredEncoding"]]
        for w in load_catalogue()["widgets"]
        if w["validation"].get("requiredEncoding")
    }


def load_tokens() -> dict[str, Any]:
    """Chart palette: {"light": {...}, "dark": {...}} keyed like the CSS (--viz-<key>)."""
    return _data("tokens.json")


def chart_spec_schema() -> dict[str, Any]:
    """JSON Schema (2020-12) for dagr-chart-spec documents."""
    return _data("dagr-chart-spec.schema.json")


def catalogue_schema() -> dict[str, Any]:
    return _data("widget-catalogue.schema.json")


def validate_chart_spec(doc: Mapping[str, Any]) -> list[str]:
    """Structural errors in a chart document (needs the `validate` extra). Cross-field rules are TS-only."""
    import jsonschema  # type: ignore[import-untyped]

    v = jsonschema.Draft202012Validator(chart_spec_schema())
    return [f"{'/'.join(map(str, e.path)) or '(root)'}: {e.message}" for e in v.iter_errors(doc)]


# --- severities (must match src/logic/events.ts; both test fixtures/severity.json) -------------

SEVERITY_LEVELS = ("critical", "error", "warning", "info", "debug")

_WORDS = {
    **dict.fromkeys(["critical", "crit", "fatal", "emergency", "emerg", "alert", "panic", "blocker", "p1", "sev1"], "critical"),
    **dict.fromkeys(["error", "err", "failure", "failed", "high", "major", "severe", "p2", "sev2"], "error"),
    **dict.fromkeys(["warning", "warn", "medium", "moderate", "minor", "p3", "sev3"], "warning"),
    **dict.fromkeys(["info", "information", "informational", "notice", "low", "ok", "success", "p4", "sev4"], "info"),
    **dict.fromkeys(["debug", "trace", "verbose", "fine"], "debug"),
}
_SYSLOG = ("critical", "critical", "critical", "error", "warning", "info", "info", "debug")


def normalize_severity(value: Any, severity_map: Optional[Mapping[str, str]] = None) -> str:
    """A source's severity value -> critical | error | warning | info | debug. `severity_map` wins (case-insensitive)."""
    if value is None or value == "":
        return "info"
    if isinstance(value, bool):
        value = str(value).lower()
    raw = str(value).strip()
    key = raw.lower()
    if severity_map:
        hit = next((lvl for k, lvl in severity_map.items() if k.lower() == key), None)
        if hit in SEVERITY_LEVELS:
            return hit
    if re.fullmatch(r"\d+", key):
        return _SYSLOG[min(7, int(key))]
    compact = re.sub(r"[\s_-]+", "", key)
    return _WORDS.get(compact) or _WORDS.get(re.split(r"[\s:_-]", key)[0]) or "info"
