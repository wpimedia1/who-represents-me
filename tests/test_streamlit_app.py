import json
import time
from pathlib import Path

import pytest
import requests
import streamlit as st
from streamlit.testing.v1 import AppTest
from streamlit.testing.v1.errors import AppTestError

import streamlit_app as app

APP_PATH = str(Path(__file__).resolve().parents[1] / "streamlit_app.py")


class DummyResponse:
    def __init__(self, *, status_code=200, json_data=None):
        self.status_code = status_code
        self._json_data = json_data if json_data is not None else {}
        self.ok = 200 <= status_code < 400

    def json(self):
        return self._json_data

    def raise_for_status(self):
        if not self.ok:
            raise requests.HTTPError(f"HTTP {self.status_code}", response=self)


def parse_error_markdown(markdown_block: str) -> dict:
    payload = markdown_block.replace("```json\n", "", 1).rsplit("\n```", 1)[0]
    return json.loads(payload)


@pytest.fixture(autouse=True)
def fresh_caches():
    st.cache_data.clear()
    st.cache_resource.clear()
    yield
    st.cache_data.clear()
    st.cache_resource.clear()


# ---------- auth placement ----------

def test_configure_api_keys_sets_openstates_header_only():
    app.configure_api_keys("openstates-key", "congress-key")
    assert app.HEADERS_OS == {"X-Api-Key": "openstates-key"}
    assert app.CONGRESS_API_KEY == "congress-key"


def test_fetch_people_uses_header_auth_and_requests_identifiers(monkeypatch):
    app.configure_api_keys("openstates-key", "congress-key")
    captured = {}

    def fake_get(url, **kwargs):
        captured["url"] = url
        captured["kwargs"] = kwargs
        return DummyResponse(json_data={"results": []})

    monkeypatch.setattr(app.requests, "get", fake_get)
    app.fetch_people(42.0, -83.0)

    assert captured["url"].endswith("/people.geo")
    assert captured["kwargs"]["headers"]["X-Api-Key"] == "openstates-key"
    assert "api_key" not in captured["kwargs"]["params"]
    assert "other_identifiers" in captured["kwargs"]["params"]["include"]


def test_fetch_congress_bills_keeps_query_api_key(monkeypatch):
    app.configure_api_keys("openstates-key", "congress-key")
    captured = {}

    def fake_get(url, **kwargs):
        captured["url"] = url
        captured["kwargs"] = kwargs
        return DummyResponse(json_data={"sponsoredLegislation": []})

    monkeypatch.setattr(app.requests, "get", fake_get)
    app.fetch_congress_bills("A000360")

    assert captured["url"].endswith("/member/A000360/sponsored-legislation")
    assert captured["kwargs"]["params"]["api_key"] == "congress-key"
    assert "headers" not in captured["kwargs"]


# ---------- federal identifier ----------

def test_resolve_bioguide_id_reads_other_identifiers():
    assert app.resolve_bioguide_id({"other_identifiers": [{"scheme": "other", "identifier": "123"}]}) is None
    assert app.resolve_bioguide_id({"identifiers": [{"scheme": "bioguide", "identifier": "J000000"}]}) is None
    person = {"other_identifiers": [{"scheme": "bioguide", "identifier": "J000000"}]}
    assert app.resolve_bioguide_id(person) == "J000000"


def test_congress_bills_use_latest_title_when_title_absent(monkeypatch):
    app.configure_api_keys("k", "congress-key")
    item = {"congress": 119, "type": "HR", "number": "12", "latestTitle": "Example Act"}
    monkeypatch.setattr(
        app.requests, "get", lambda url, **kw: DummyResponse(json_data={"sponsoredLegislation": [item]})
    )
    assert app.fetch_congress_bills("A000360") == ["- [119 HR 12] Example Act"]


# ---------- geocoding ----------

def test_geocode_timeout_error_is_sanitized(monkeypatch):
    def fake_get(*args, **kwargs):
        raise requests.Timeout("secret-token-should-not-leak")

    monkeypatch.setattr(app.requests, "get", fake_get)
    _, _, err = app.geocode("Detroit, MI")
    msg = parse_error_markdown(err)["error"]["message"]

    assert "secret-token" not in msg
    assert "timed out" in msg.lower()


def test_geocode_transient_error_is_not_cached(monkeypatch):
    calls = {"n": 0}

    def flaky(url, **kwargs):
        calls["n"] += 1
        if calls["n"] == 1:
            return DummyResponse(status_code=429)
        return DummyResponse(json_data=[{"lat": "43.0481", "lon": "-76.1474"}])

    monkeypatch.setattr(app.requests, "get", flaky)
    first = app.geocode("syracuse ny")
    second = app.geocode("syracuse ny")

    assert first[2] is not None and "busy" in parse_error_markdown(first[2])["error"]["message"].lower()
    assert second == (43.0481, -76.1474, None)
    assert calls["n"] == 2


def test_geocode_success_is_cached_and_identifies_app(monkeypatch):
    seen = []

    def fake_get(url, **kwargs):
        seen.append(kwargs)
        return DummyResponse(json_data=[{"lat": "1", "lon": "2"}])

    monkeypatch.setattr(app.requests, "get", fake_get)
    assert app.geocode("Detroit, MI") == (1.0, 2.0, None)
    assert app.geocode("Detroit, MI") == (1.0, 2.0, None)
    assert len(seen) == 1
    assert seen[0]["headers"]["User-Agent"] == app.NOMINATIM_USER_AGENT


def test_nominatim_calls_are_spaced_app_wide(monkeypatch):
    stamps = []

    def fake_get(url, **kwargs):
        stamps.append(time.monotonic())
        return DummyResponse(json_data=[{"lat": "1", "lon": "2"}])

    monkeypatch.setattr(app.requests, "get", fake_get)
    app.geocode("Detroit, MI")
    app.geocode("Lansing, MI")

    assert len(stamps) == 2
    assert stamps[1] - stamps[0] >= app.NOMINATIM_MIN_INTERVAL_SECONDS - 0.01


# ---------- bills: errors are not cached ----------

def test_openstates_bills_rate_limit_is_not_cached(monkeypatch):
    app.configure_api_keys("k", "")
    responses = [
        DummyResponse(status_code=429),
        DummyResponse(json_data={"results": [{"identifier": "HB 1", "title": "Roads"}]}),
    ]
    monkeypatch.setattr(app.requests, "get", lambda url, **kw: responses.pop(0))

    assert app.fetch_openstates_bills("ocd-person/1", "ocd-jurisdiction/x") == ["- Rate limited (429) - try again shortly"]
    assert app.fetch_openstates_bills("ocd-person/1", "ocd-jurisdiction/x") == ["- HB 1 - Roads"]
    assert responses == []


def test_congress_bills_server_error_is_not_cached(monkeypatch):
    app.configure_api_keys("k", "congress-key")
    responses = [
        DummyResponse(status_code=500),
        DummyResponse(json_data={"sponsoredLegislation": [{"congress": 119, "type": "S", "number": "9", "title": "T"}]}),
    ]
    monkeypatch.setattr(app.requests, "get", lambda url, **kw: responses.pop(0))

    assert app.fetch_congress_bills("A000360") == ["- Congress.gov error 500"]
    assert app.fetch_congress_bills("A000360") == ["- [119 S 9] T"]
    assert responses == []


# ---------- rate limiting ----------

def test_sliding_window_limiter_caps_events():
    limiter = app.SlidingWindowLimiter(2, 60.0)
    assert limiter.try_acquire() is True
    assert limiter.try_acquire() is True
    assert limiter.try_acquire() is False


# ---------- full app behavior (AppTest) ----------

FEDERAL = {
    "id": "ocd-person/fed",
    "name": "Fed Member",
    "party": "Independent",
    "current_role": {"title": "Senator"},
    "jurisdiction": {"id": "ocd-jurisdiction/country:us/government", "name": "United States", "classification": "country"},
    "other_identifiers": [{"scheme": "bioguide", "identifier": "F000001"}],
}
STATE = {
    "id": "ocd-person/state",
    "name": "State Member",
    "party": "Independent",
    "current_role": {"title": "Senator"},
    "jurisdiction": {"id": "ocd-jurisdiction/country:us/state:ny/government", "name": "New York", "classification": "state"},
}


def make_router(calls, people_response=None):
    def route(url, **kwargs):
        calls.append((url, kwargs))
        if url.endswith("/people.geo"):
            if isinstance(people_response, Exception):
                raise people_response
            return people_response or DummyResponse(json_data={"results": [FEDERAL, STATE]})
        if url.endswith("/member/F000001/sponsored-legislation"):
            return DummyResponse(json_data={"sponsoredLegislation": [
                {"congress": 119, "type": "S", "number": "1", "title": "Federal Bill"}]})
        if url.endswith("/bills"):
            assert kwargs["params"]["sponsor"] == "ocd-person/state"
            assert kwargs["params"]["jurisdiction"] == "ocd-jurisdiction/country:us/state:ny/government"
            return DummyResponse(json_data={"results": [{"identifier": "S 100", "title": "State Bill"}]})
        raise AssertionError(f"unexpected URL {url}")
    return route


def new_app():
    at = AppTest.from_file(APP_PATH, default_timeout=30)
    at.secrets["OPEN_API_KEY"] = "openstates-key"
    at.secrets["CONGRESS_API_KEY"] = "congress-key"
    return at


def submit_coords(at, lat=43.0481, lng=-76.1474):
    at.number_input[0].set_value(lat)
    at.number_input[1].set_value(lng)
    at.button[0].click()
    return at.run()


def all_text(at):
    parts = [m.value for m in at.markdown] + [e.value for e in at.error] + [w.value for w in at.warning]
    return "\n".join(str(p) for p in parts)


def test_state_reps_get_state_bills_and_federal_reps_get_federal_bills(monkeypatch):
    calls = []
    monkeypatch.setattr(requests, "get", make_router(calls))
    at = new_app().run()
    submit_coords(at)

    assert not at.exception
    text = all_text(at)
    fed_block, state_block = text.split("### State Member")
    assert "[119 S 1] Federal Bill" in fed_block and "State Bill" not in fed_block
    assert "S 100 - State Bill" in state_block and "Federal Bill" not in state_block


def test_people_lookup_timeout_shows_specific_error(monkeypatch):
    calls = []
    monkeypatch.setattr(requests, "get", make_router(calls, requests.Timeout("boom")))
    at = new_app().run()
    submit_coords(at)

    assert not at.exception
    assert "timed out" in all_text(at)
    assert "Unexpected application error" not in all_text(at)


def test_duplicate_submit_is_blocked_while_running(monkeypatch):
    calls = []
    monkeypatch.setattr(requests, "get", make_router(calls))
    at = new_app().run()
    at.session_state["running"] = True
    at.run()

    assert at.button[0].disabled is True
    with pytest.raises(AppTestError, match="disabled"):
        submit_coords(at)
    assert calls == []


def test_session_cooldown_blocks_rapid_second_lookup(monkeypatch):
    calls = []
    monkeypatch.setattr(requests, "get", make_router(calls))
    at = new_app().run()
    submit_coords(at)
    first_count = len(calls)
    submit_coords(at)

    assert first_count > 0
    assert len(calls) == first_count
    assert "before searching again" in all_text(at)


def test_global_lookup_cap_applies_across_sessions(monkeypatch):
    calls = []
    empty = DummyResponse(json_data={"results": []})
    monkeypatch.setattr(requests, "get", make_router(calls, empty))
    # Each AppTest is a separate browser session; the cap is shared by all of them.
    for i in range(app.GLOBAL_MAX_LOOKUPS_PER_MINUTE):
        submit_coords(new_app().run(), lat=40.0 + i / 100)
    admitted = len(calls)
    blocked = submit_coords(new_app().run(), lat=41.0)

    assert admitted == app.GLOBAL_MAX_LOOKUPS_PER_MINUTE
    assert len(calls) == admitted
    assert "too many lookups" in all_text(blocked)
