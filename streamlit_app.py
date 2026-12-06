import json
import logging
import math
import os
import threading
import time
from collections import deque

import requests
import streamlit as st

logger = logging.getLogger("who_represents_me")

# ======= CONFIG =======
BASE_OS = "https://v3.openstates.org"
BASE_CONG = "https://api.congress.gov/v3"
NOMINATIM_SEARCH_URL = "https://nominatim.openstreetmap.org/search"
NOMINATIM_USER_AGENT = "WhoRepresentsMe/1.0 (+https://github.com/wpimedia1/who-represents-me)"
BILLS_PER_PAGE = 5
GEOCODE_TIMEOUT_SECONDS = 12
PEOPLE_TIMEOUT_SECONDS = 20
STATE_BILLS_TIMEOUT_SECONDS = 18
CONGRESS_BILLS_TIMEOUT_SECONDS = 16

# Nominatim usage policy: at most 1 request/second summed over all users of the app.
NOMINATIM_MIN_INTERVAL_SECONDS = 1.0
# Abuse and quota controls. Tune to your OpenStates / Congress.gov key limits.
SESSION_COOLDOWN_SECONDS = 5
GLOBAL_MAX_LOOKUPS_PER_MINUTE = 20
MAX_LOCATION_CHARS = 120

OPEN_API_KEY = ""
CONGRESS_API_KEY = ""
HEADERS_OS = {}


def configure_api_keys(open_api_key: str, congress_api_key: str) -> None:
    """Configures API keys and request headers."""
    global OPEN_API_KEY, CONGRESS_API_KEY, HEADERS_OS
    OPEN_API_KEY = (open_api_key or "").strip()
    CONGRESS_API_KEY = (congress_api_key or "").strip()
    HEADERS_OS = {"X-Api-Key": OPEN_API_KEY} if OPEN_API_KEY else {}


def read_secret(key: str, default: str = "") -> str:
    """Reads a secret with environment fallback for non-Streamlit test runs."""
    try:
        return st.secrets.get(key, default)
    except Exception:
        return os.getenv(key, default)


configure_api_keys(
    os.getenv("OPEN_API_KEY", ""),
    os.getenv("CONGRESS_API_KEY", ""),
)


# ======= UTIL =======
def jerr(name, message, meta=None):
    """Formats an error as a JSON markdown block."""
    error = {
        "error": {
            "name": name,
            "message": message,
        }
    }
    if meta is not None:
        error["error"]["meta"] = meta
    return "```json\n" + json.dumps(error, indent=2) + "\n```"


class UpstreamError(Exception):
    """A non-success HTTP status from an upstream API. Raised so st.cache_data does not store it."""

    def __init__(self, service: str, status_code: int):
        super().__init__(f"{service} returned HTTP {status_code}")
        self.service = service
        self.status_code = status_code

    def as_line(self) -> str:
        if self.status_code == 429:
            return "- Rate limited (429) - try again shortly"
        return f"- {self.service} error {self.status_code}"


class MinIntervalThrottle:
    """Process-wide spacing between calls (shared by every session of this app)."""

    def __init__(self, min_interval_seconds: float):
        self._min_interval = min_interval_seconds
        self._lock = threading.Lock()
        self._last_call = None

    def wait(self) -> None:
        with self._lock:
            if self._last_call is not None:
                delay = self._last_call + self._min_interval - time.monotonic()
                if delay > 0:
                    time.sleep(delay)
            self._last_call = time.monotonic()


class SlidingWindowLimiter:
    """Process-wide cap on events per window (shared by every session of this app)."""

    def __init__(self, max_events: int, window_seconds: float):
        self._max_events = max_events
        self._window = window_seconds
        self._events = deque()
        self._lock = threading.Lock()

    def try_acquire(self) -> bool:
        with self._lock:
            now = time.monotonic()
            while self._events and now - self._events[0] >= self._window:
                self._events.popleft()
            if len(self._events) >= self._max_events:
                return False
            self._events.append(now)
            return True


@st.cache_resource
def get_nominatim_throttle() -> MinIntervalThrottle:
    return MinIntervalThrottle(NOMINATIM_MIN_INTERVAL_SECONDS)


@st.cache_resource
def get_lookup_limiter() -> SlidingWindowLimiter:
    return SlidingWindowLimiter(GLOBAL_MAX_LOOKUPS_PER_MINUTE, 60.0)


# ======= GEOCODING =======
@st.cache_data(ttl=3600, show_spinner=False)
def _geocode_cached(location):
    """Calls Nominatim. Errors raise, so only successes and genuine no-match results are cached."""
    get_nominatim_throttle().wait()
    response = requests.get(
        NOMINATIM_SEARCH_URL,
        params={"q": location, "format": "json", "limit": 1},
        headers={"User-Agent": NOMINATIM_USER_AGENT},
        timeout=GEOCODE_TIMEOUT_SECONDS,
    )
    if not response.ok:
        raise UpstreamError("Geocoding", response.status_code)
    data = response.json()
    if not data:
        return None
    return float(data[0]["lat"]), float(data[0]["lon"])


def geocode(location):
    """Converts a location string to (lat, lng, None) or (None, None, error_markdown)."""
    location = (location or "").strip()
    if not location:
        return None, None, jerr("GeoError", "No location provided.")
    try:
        result = _geocode_cached(location)
    except requests.Timeout:
        return None, None, jerr("GeoError", "Geocoding timed out. Try again.")
    except UpstreamError as exc:
        logger.warning("Nominatim returned HTTP %s", exc.status_code)
        if exc.status_code == 429:
            return None, None, jerr("GeoError", "Geocoding service is busy. Wait a few seconds and try again.")
        return None, None, jerr("GeoError", "Geocoding request failed.")
    except requests.RequestException:
        return None, None, jerr("GeoError", "Geocoding request failed.")
    except (KeyError, TypeError, ValueError, IndexError):
        return None, None, jerr("GeoError", "Geocoding response could not be parsed.")
    if result is None:
        return None, None, jerr("GeoError", f"No results for '{location}'.")
    return result[0], result[1], None


def is_federal(juris: dict) -> bool:
    """Checks if a jurisdiction dict represents the US Federal government."""
    if not juris:
        return False
    name_value = (juris.get("name") or "").lower()
    id_value = (juris.get("id") or "").lower()
    class_value = (juris.get("classification") or "").lower()
    return (
        name_value == "united states"
        or id_value == "ocd-jurisdiction/country:us/government"
        or class_value == "country"
    )


# ======= API CALLS (Cached) =======
@st.cache_data(ttl=600, show_spinner=False)
def fetch_people(lat, lng):
    """Fetches people from OpenStates API by coordinates. Errors raise and are not cached."""
    params = {"lat": lat, "lng": lng, "include": ["offices", "other_identifiers"]}
    response = requests.get(
        f"{BASE_OS}/people.geo",
        headers=HEADERS_OS,
        params=params,
        timeout=PEOPLE_TIMEOUT_SECONDS,
    )
    if response.status_code == 429:
        time.sleep(2.0)
        response = requests.get(
            f"{BASE_OS}/people.geo",
            headers=HEADERS_OS,
            params=params,
            timeout=PEOPLE_TIMEOUT_SECONDS,
        )
    response.raise_for_status()
    return response.json().get("results", [])


@st.cache_data(ttl=600, show_spinner=False)
def _openstates_bills_cached(person_id, juris_id):
    params = {
        "sponsor": person_id,
        "jurisdiction": juris_id,
        "sort": "updated_desc",
        "per_page": BILLS_PER_PAGE,
    }
    response = requests.get(
        f"{BASE_OS}/bills",
        headers=HEADERS_OS,
        params=params,
        timeout=STATE_BILLS_TIMEOUT_SECONDS,
    )
    if not response.ok:
        raise UpstreamError("OpenStates bills", response.status_code)
    bills = response.json().get("results", [])
    return [f"- {b.get('identifier', '?')} - {b.get('title', 'No title')}" for b in bills] or ["- None"]


def fetch_openstates_bills(person_id, juris_id):
    """Fetches recent bills for a state-level person. Failures are shown, never cached."""
    try:
        return _openstates_bills_cached(person_id, juris_id)
    except UpstreamError as exc:
        logger.warning("OpenStates bills returned HTTP %s", exc.status_code)
        return [exc.as_line()]
    except requests.Timeout:
        return ["- OpenStates bills request timed out"]
    except requests.RequestException:
        return ["- OpenStates bills request failed"]
    except ValueError:
        return ["- OpenStates bills response could not be parsed"]


def resolve_bioguide_id(person_dict):
    """Finds Bioguide ID only from authoritative OpenStates identifiers (`other_identifiers`)."""
    for ident in person_dict.get("other_identifiers") or []:
        if (ident.get("scheme") or "").lower() == "bioguide" and ident.get("identifier"):
            return ident.get("identifier")
    return None


@st.cache_data(ttl=600, show_spinner=False)
def _congress_bills_cached(bioguide_id):
    # Congress.gov compatibility note:
    # Keep api_key in query params until endpoint-level verification confirms header-only parity.
    # If this app is deployed behind a reverse proxy, scrub query strings from access logs.
    params = {"format": "json", "limit": BILLS_PER_PAGE, "api_key": CONGRESS_API_KEY}
    response = requests.get(
        f"{BASE_CONG}/member/{bioguide_id}/sponsored-legislation",
        params=params,
        timeout=CONGRESS_BILLS_TIMEOUT_SECONDS,
    )
    if not response.ok:
        raise UpstreamError("Congress.gov", response.status_code)

    data = response.json() or {}
    bills = data.get("sponsoredLegislation", [])
    results = []
    for bill in bills[:BILLS_PER_PAGE]:
        congress = bill.get("congress", "?")
        bill_type = bill.get("type") or ""
        bill_number = bill.get("number") or ""
        if not bill_type and bill.get("amendmentNumber"):
            bill_type, bill_number = "Amendment", bill.get("amendmentNumber")
        title = bill.get("title") or bill.get("latestTitle") or "No title available"
        results.append(f"- [{congress} {bill_type} {bill_number}] {title}")
    return results or ["- None"]


def fetch_congress_bills(bioguide_id):
    """Fetches recent bills sponsored by a federal member. Failures are shown, never cached."""
    if not CONGRESS_API_KEY:
        return ["- congress.gov key not configured"]
    if not bioguide_id:
        return ["- No bioguide ID available to fetch bills"]
    try:
        return _congress_bills_cached(bioguide_id)
    except UpstreamError as exc:
        # Log status only: the request URL carries api_key.
        logger.warning("Congress.gov returned HTTP %s", exc.status_code)
        return [exc.as_line()]
    except requests.Timeout:
        return ["- Congress.gov request timed out"]
    except requests.RequestException:
        return ["- Congress.gov request failed"]
    except ValueError:
        return ["- Congress.gov response could not be parsed"]


def initialize_session_state() -> None:
    """Initializes session variables used by app flow."""
    if "running" not in st.session_state:
        st.session_state.running = False
    if "last_output" not in st.session_state:
        st.session_state.last_output = "Ready"
    if "last_lookup_at" not in st.session_state:
        st.session_state.last_lookup_at = 0.0


def render_lookup_form():
    """Renders responsive inputs and returns submitted values."""
    with st.form("lookup_form", clear_on_submit=False):
        loc = st.text_input(
            "Location (City, State)",
            placeholder="e.g., Detroit, MI",
            help="Use either location text or latitude/longitude coordinates.",
            max_chars=MAX_LOCATION_CHARS,
        )
        col1, col2 = st.columns(2)
        with col1:
            lat_in = st.number_input(
                "Latitude",
                value=None,
                min_value=-90.0,
                max_value=90.0,
                placeholder="e.g., 42.3314",
                format="%.6f",
            )
        with col2:
            lng_in = st.number_input(
                "Longitude",
                value=None,
                min_value=-180.0,
                max_value=180.0,
                placeholder="e.g., -83.0458",
                format="%.6f",
            )
        submitted = st.form_submit_button(
            "Find My Representatives",
            type="primary",
            disabled=st.session_state.running,
            width="stretch",
        )
    return submitted, loc, lat_in, lng_in


def admit_lookup():
    """Applies per-session cooldown and the app-wide lookup cap. Returns an error markdown or None."""
    now = time.time()
    remaining = SESSION_COOLDOWN_SECONDS - (now - st.session_state.last_lookup_at)
    if remaining > 0:
        return jerr("RateLimited", f"Wait {math.ceil(remaining)}s before searching again.")
    if not get_lookup_limiter().try_acquire():
        logger.warning("Global lookup cap reached (%s/min)", GLOBAL_MAX_LOOKUPS_PER_MINUTE)
        return jerr("Busy", "The service is handling too many lookups. Try again in a minute.")
    st.session_state.last_lookup_at = now
    return None


def main() -> None:
    configure_api_keys(
        read_secret("OPEN_API_KEY", ""),
        read_secret("CONGRESS_API_KEY", ""),
    )

    st.set_page_config(page_title="Who Reps Me | Civic Map", layout="wide")
    st.title("Who Represents Me")

    if not OPEN_API_KEY:
        st.error("Missing OPEN_API_KEY in Streamlit secrets. Please add it to ./.streamlit/secrets.toml")
        st.stop()

    initialize_session_state()
    output_area = st.empty()
    output_area.markdown(st.session_state.last_output)
    submitted, loc, lat_in, lng_in = render_lookup_form()

    if submitted and st.session_state.running:
        output_area.warning(jerr("BusyError", "A lookup is already in progress."))
        return

    if not submitted:
        return

    denied = admit_lookup()
    if denied:
        output_area.warning(denied)
        st.session_state.last_output = denied
        return

    st.session_state.running = True
    lat, lng = lat_in, lng_in
    out = []

    with st.status("Starting lookup...") as status:
        try:
            if loc:
                status.update(label=f"Geocoding '{loc}'...")
                lat, lng, geo_err = geocode(loc)
                if geo_err:
                    output_area.error(geo_err)
                    status.error("Geocoding failed.")
                    st.session_state.last_output = geo_err
                    st.stop()

            if lat is None or lng is None:
                err = jerr("InputError", "Provide coordinates or a City, State string.")
                output_area.error(err)
                status.warning("No location provided.")
                st.session_state.last_output = err
                st.stop()

            loc_str = f"({lat:.6f}, {lng:.6f})"
            status.update(label=f"Resolving reps for {loc_str}...")
            output_area.markdown(f"Resolving representatives for **{loc_str}**...")

            people_err = None
            try:
                people = fetch_people(lat, lng)
            except requests.Timeout:
                people_err = "Representative lookup timed out. Try again."
            except requests.HTTPError as exc:
                status_code = exc.response.status_code if exc.response is not None else "?"
                logger.warning("OpenStates people.geo returned HTTP %s", status_code)
                if status_code == 429:
                    people_err = "Representative service is rate limited. Try again shortly."
                else:
                    people_err = "Representative lookup failed."
            except requests.RequestException:
                people_err = "Representative lookup failed (network error)."
            if people_err:
                err = jerr("HTTPError", people_err)
                output_area.error(err)
                status.error("Failed to fetch representatives.")
                st.session_state.last_output = err
                st.stop()

            if not people:
                err = jerr("EmptyResults", "No representatives found.", {"lat": lat, "lng": lng})
                output_area.warning(err)
                status.warning("No representatives found.")
                st.session_state.last_output = err
                st.stop()

            status.update(label=f"Found {len(people)} reps. Fetching bills...")
            out = [f"**Location:** {loc_str}", ""]

            for idx, person in enumerate(people, start=1):
                name = person.get("name", "N/A")
                party = person.get("party", "Unknown")
                role = (person.get("current_role") or {}).get("title", "Unknown")
                juris = person.get("jurisdiction") or {}

                out.append(f"### {name} ({party}) - {role}")
                out.append(f"Jurisdiction: {juris.get('name', '')}")

                offices = person.get("offices", []) or person.get("contact_details", [])
                if offices:
                    out.append("**Contact:**")
                    for office in offices:
                        if isinstance(office, dict):
                            addr = office.get("address") or office.get("value") or ""
                            voice = office.get("voice") or office.get("voice_number") or ""
                            line = ", ".join(part for part in [addr, voice] if part)
                            if line:
                                out.append(f"- {line}")

                if is_federal(juris):
                    out.append("\n**Federal (Congress.gov)**")
                    bioguide_id = resolve_bioguide_id(person)
                    if bioguide_id:
                        out += fetch_congress_bills(bioguide_id)
                    else:
                        out.append("- *Missing authoritative Bioguide ID for sponsor search*")
                else:
                    out.append("\n**State (OpenStates)**")
                    out += fetch_openstates_bills(person.get("id", ""), juris.get("id", ""))

                out.append("\n---\n")
                status_msg = f"Fetching bills for {name}... ({idx}/{len(people)})"
                status.update(label=status_msg)
                rendered = "\n".join(out) + f"\n\n*({status_msg})*"
                output_area.markdown(rendered)
                st.session_state.last_output = rendered
                time.sleep(0.12)

            final_output = "\n".join(out)
            status.success("Lookup complete.")
            output_area.markdown(final_output)
            st.session_state.last_output = final_output

        except Exception:
            logger.exception("Unhandled error during lookup")
            err = jerr("UnhandledException", "Unexpected application error. Retry the request.")
            output_area.error(err)
            status.error("An unexpected error occurred.")
            st.session_state.last_output = err

        finally:
            st.session_state.running = False


if __name__ == "__main__":
    main()
