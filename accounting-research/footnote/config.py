"""Paths and settings. Everything private stays in data/, library/ and settings.json (git-ignored)."""
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = Path(os.environ.get("FOOTNOTE_DATA", ROOT / "data"))
LIBRARY = Path(os.environ.get("FOOTNOTE_LIBRARY", ROOT / "library"))
SOURCES = ROOT / "sources.json"
SETTINGS = ROOT / "settings.json"


def setting(name, default=None):
    """An environment variable FOOTNOTE_<NAME> wins over settings.json."""
    env = os.environ.get("FOOTNOTE_" + name.upper())
    if env:
        return env
    if SETTINGS.exists():
        return json.loads(SETTINGS.read_text()).get(name, default)
    return default


def sources():
    return json.loads(SOURCES.read_text())
