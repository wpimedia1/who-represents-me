"""Same-origin production server for the civic map and credentialed API calls."""
from collections import OrderedDict, deque
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import math
import os
import re
import threading
import time
import tomllib
from urllib.parse import urlsplit

import requests
from flask import Flask, jsonify, request, send_from_directory
from werkzeug.exceptions import HTTPException

ROOT = Path(__file__).resolve().parent
STATIC = ROOT / 'frontend' / 'dist' / 'client'
TIGER = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Legislative/MapServer'
OS = 'https://v3.openstates.org'
CONGRESS = 'https://api.congress.gov/v3'


class ServiceError(Exception):
    def __init__(self, message, status=502):
        self.message, self.status = message, status


def safe_url(value):
    if not isinstance(value, str):
        return None
    try:
        url = urlsplit(value)
        if url.scheme == 'https' and url.hostname and not url.username and not url.password:
            return value
    except ValueError:
        pass
    return None


def credentials():
    values = {}
    path = ROOT / '.streamlit' / 'secrets.toml'
    if path.exists():
        with path.open('rb') as handle:
            values = tomllib.load(handle)
    return {key: os.environ.get(key, values.get(key, '')).strip() for key in ('OPEN_API_KEY', 'CONGRESS_API_KEY')}


class CivicService:
    def __init__(self, keys):
        self.keys = keys
        self.cache = OrderedDict()
        self.lock = threading.Lock()
        self.geo_lock = threading.Lock()
        self.geo_last = 0.0
        self.events = deque()

    def admit(self):
        with self.lock:
            now = time.monotonic()
            while self.events and self.events[0] < now - 60:
                self.events.popleft()
            if len(self.events) >= 40:
                raise ServiceError('The service is busy. Please try again in a minute.', 429)
            self.events.append(now)

    def cached(self, key, ttl, loader):
        with self.lock:
            item = self.cache.get(key)
            if item and item[0] > time.monotonic():
                self.cache.move_to_end(key)
                return item[1]
        value = loader()  # Failed requests never enter the cache.
        with self.lock:
            self.cache[key] = (time.monotonic() + ttl, value)
            self.cache.move_to_end(key)
            while len(self.cache) > 256:
                self.cache.popitem(last=False)
        return value

    def get(self, service, url, params=None, headers=None):
        try:
            response = requests.get(url, params=params, headers=headers, timeout=(5, 18), allow_redirects=False)
            if response.status_code == 429:
                raise ServiceError(f'{service} is rate limited. Please try again shortly.', 429)
            if response.status_code in (401, 403):
                raise ServiceError(f'{service} access is unavailable. The site operator must check its API configuration.', 503)
            if response.status_code != 200:
                raise ServiceError(f'{service} could not complete the request. Please try again.')
            return response.json()
        except requests.Timeout:
            raise ServiceError(f'{service} timed out. Please try again.') from None
        except (requests.RequestException, ValueError):
            # Never expose or log exceptions: Congress URLs contain the credential.
            raise ServiceError(f'{service} could not be reached or returned unreadable data.') from None

    def geocode(self, query):
        def load():
            with self.geo_lock:
                time.sleep(max(0, 1.05 - (time.monotonic() - self.geo_last)))
                self.geo_last = time.monotonic()
                data = self.get('Location search', 'https://nominatim.openstreetmap.org/search',
                                {'q': query, 'format': 'json', 'limit': 1, 'countrycodes': 'us', 'addressdetails': 1},
                                {'User-Agent': 'WhoRepresentsMe/2.0 (+https://github.com/wpimedia1/who-represents-me)'})
            if not isinstance(data, list):
                raise ServiceError('Location search returned an invalid response.')
            if not data:
                raise ServiceError('No U.S. location found. Try a street address with city and state.', 404)
            result = data[0]
            lat, lng = coordinates(result.get('lat'), result.get('lon'))
            return {'name': result.get('display_name', query), 'lat': lat, 'lng': lng,
                    'approximate': result.get('addresstype') not in ('house', 'building', 'amenity')}
        return self.cached(('geo', query.casefold()), 3600, load)

    def people(self, lat, lng):
        if not self.keys['OPEN_API_KEY']:
            raise ServiceError('Representative lookup is not configured. The site operator must add the OpenStates API key.', 503)
        def load():
            data = self.get('OpenStates', OS + '/people.geo', {'lat': lat, 'lng': lng, 'include': ['offices', 'other_identifiers', 'links']}, {'X-Api-Key': self.keys['OPEN_API_KEY']})
            if not isinstance(data, dict) or not isinstance(data.get('results'), list):
                raise ServiceError('OpenStates returned an invalid representative list.')
            people = [self.person(p) for p in data['results'] if isinstance(p, dict) and p.get('id')]
            return sorted(people, key=lambda p: {'senate': 0, 'house': 1, 'congress': 2, 'federal-senate': 3}.get(p['chamber'], 4))
        return self.cached(('people', lat, lng), 600, load)

    @staticmethod
    def person(p):
        role = p.get('current_role') or {}
        juris = p.get('jurisdiction') or {}
        federal = juris.get('id') == 'ocd-jurisdiction/country:us/government'
        classification = role.get('org_classification')
        chamber = ('congress' if classification == 'lower' else 'federal-senate') if federal else ('senate' if classification == 'upper' else 'house' if classification == 'lower' else 'unknown')
        links = [safe_url(item.get('url')) for item in (p.get('links') or []) if isinstance(item, dict)]
        offices = [{'name': o.get('name') or 'Office', 'address': str(o.get('address') or ''), 'phone': str(o.get('voice') or ''), 'email': str(o.get('email') or '')} for o in (p.get('offices') or []) if isinstance(o, dict)]
        if p.get('email'):
            if offices and not offices[0]['email']:
                offices[0]['email'] = str(p['email'])
            elif not offices:
                offices = [{'name': 'Office', 'address': '', 'phone': '', 'email': str(p['email'])}]
        bioguide = next((i.get('identifier') for i in p.get('other_identifiers') or [] if isinstance(i, dict) and i.get('scheme') == 'bioguide' and re.fullmatch(r'[A-Za-z]\d{6}', str(i.get('identifier', '')))), None)
        return {'id': p['id'], 'name': str(p.get('name') or 'Name unavailable'), 'role': role.get('title') or ('State Senator' if chamber == 'senate' else 'State Representative' if chamber == 'house' else 'Representative'), 'chamber': chamber, 'district': str(role.get('district') or ''), 'jurisdiction': juris.get('name') or '', 'jurisdiction_id': juris.get('id') or '', 'party': p.get('party') or 'Not listed', 'image': safe_url(p.get('image')), 'website': next((link for link in links if link), None), 'offices': offices, 'bioguide': bioguide, 'federal': federal}

    def boundary(self, person, lat, lng):
        if person['chamber'] == 'federal-senate':
            def state_boundary():
                source = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/0'
                data = self.get('Census state map', source + '/query', {'f': 'geojson', 'geometry': f'{lng},{lat}', 'geometryType': 'esriGeometryPoint', 'inSR': 4326, 'spatialRel': 'esriSpatialRelIntersects', 'outFields': 'NAME,GEOID', 'outSR': 4326, 'returnGeometry': 'true', 'maxAllowableOffset': 0.001})
                if not isinstance(data, dict) or data.get('error') or not isinstance(data.get('features'), list) or not data['features'] or not all(isinstance(f, dict) and f.get('geometry') for f in data['features']):
                    raise ServiceError('A state boundary is not available for this location.')
                return {'geometry': data, 'vintage': '2026 state boundaries', 'source': source, 'message': None}
            return self.cached(('state-boundary', lat, lng), 86400, state_boundary)
        layer = {'senate': 5, 'house': 6, 'congress': 4}.get(person['chamber'])
        if layer is None:
            return {'geometry': None, 'message': 'A matching district boundary is not available for this office.'}
        def load():
            data = self.get('Census district map', f'{TIGER}/{layer}/query', {'f': 'geojson', 'geometry': f'{lng},{lat}', 'geometryType': 'esriGeometryPoint', 'inSR': 4326, 'spatialRel': 'esriSpatialRelIntersects', 'outFields': 'NAME,BASENAME,GEOID', 'outSR': 4326, 'returnGeometry': 'true', 'maxAllowableOffset': 0.0001})
            if not isinstance(data, dict) or data.get('error') or not isinstance(data.get('features'), list):
                raise ServiceError('Census returned an invalid district boundary.')
            # Do not attach a point's district to an official with a different district.
            def canonical(value):
                value = re.sub(r'^[a-z]{2}-', '', str(value).strip().casefold())
                return (value.lstrip('0') or '0') if value else None
            matches = [f for f in data['features'] if isinstance(f, dict) and f.get('geometry') and canonical(person['district']) is not None and canonical((f.get('properties') or {}).get('BASENAME', '')) == canonical(person['district'])]
            if not matches:
                return {'geometry': None, 'message': 'Census and representative district records do not match. No boundary is shown.'}
            return {'geometry': {'type': 'FeatureCollection', 'features': matches}, 'vintage': '119th Congress' if layer == 4 else '2024 state legislative districts', 'source': TIGER, 'message': None}
        return self.cached(('boundary', layer, person['district'], lat, lng), 86400, load)

    def bills(self, person):
        def load():
            if person['federal']:
                if not self.keys['CONGRESS_API_KEY']:
                    raise ServiceError('Congress.gov bill lookup is not configured.', 503)
                if not person['bioguide']:
                    raise ServiceError('No authoritative Bioguide ID is available for this representative.', 404)
                # Congress.gov query-key transport is intentional. Never log full URLs.
                data = self.get('Congress.gov', CONGRESS + f"/member/{person['bioguide']}/sponsored-legislation", {'api_key': self.keys['CONGRESS_API_KEY'], 'format': 'json', 'limit': 5})
                if not isinstance(data, dict) or not isinstance(data.get('sponsoredLegislation'), list) or not all(isinstance(b, dict) for b in data['sponsoredLegislation']):
                    raise ServiceError('Congress.gov returned an invalid bill list.')
                raw = data['sponsoredLegislation']
                rows = []
                for b in raw[:5]:
                    kind = str(b.get('type', '')).lower()
                    route = {'hr': 'house-bill', 's': 'senate-bill', 'hjres': 'house-joint-resolution', 'sjres': 'senate-joint-resolution', 'hres': 'house-resolution', 'sres': 'senate-resolution', 'hconres': 'house-concurrent-resolution', 'sconres': 'senate-concurrent-resolution'}.get(kind)
                    congress, num = str(b.get('congress', '')), str(b.get('number', ''))
                    url = f'https://www.congress.gov/bill/{congress}th-congress/{route}/{num}' if route and congress.isdigit() and num.isdigit() else None
                    action = b.get('latestAction') or {}
                    rows.append({'id': f'{congress}-{kind}-{num}', 'identifier': f'{kind.upper()} {num}', 'title': b.get('title') or b.get('latestTitle') or 'Title unavailable', 'date': action.get('actionDate'), 'status': action.get('text') or 'Status not listed', 'url': url})
                return rows
            data = self.get('OpenStates bills', OS + '/bills', {'sponsor': person['id'], 'jurisdiction': person['jurisdiction_id'], 'sort': 'updated_desc', 'per_page': 5}, {'X-Api-Key': self.keys['OPEN_API_KEY']})
            if not isinstance(data, dict) or not isinstance(data.get('results'), list) or not all(isinstance(b, dict) for b in data['results']):
                raise ServiceError('OpenStates returned an invalid bill list.')
            return [{'id': b.get('id'), 'identifier': b.get('identifier') or 'Bill', 'title': b.get('title') or 'Title unavailable', 'date': b.get('latest_action_date') or b.get('updated_at'), 'status': b.get('latest_action_description') or 'Status not listed', 'url': safe_url(b.get('openstates_url'))} for b in data['results'][:5]]
        return self.cached(('bills', person['id']), 600, load)


def coordinates(lat, lng):
    try:
        if isinstance(lat, bool) or isinstance(lng, bool):
            raise ValueError
        lat, lng = float(lat), float(lng)
        if not math.isfinite(lat) or not math.isfinite(lng) or not -90 <= lat <= 90 or not -180 <= lng <= 180:
            raise ValueError
        return lat, lng
    except (TypeError, ValueError):
        raise ServiceError('Valid latitude and longitude are required.', 400) from None


def create_app(keys=None):
    app = Flask(__name__, static_folder=None)
    app.config['MAX_CONTENT_LENGTH'] = 4096
    service = CivicService(keys if keys is not None else credentials())
    app.extensions['civic'] = service

    @app.after_request
    def security(response):
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['X-Frame-Options'] = 'DENY'
        response.headers['Referrer-Policy'] = 'strict-origin-when-cross-origin'
        response.headers['Permissions-Policy'] = 'camera=(), microphone=(), geolocation=(self)'
        response.headers['Content-Security-Policy'] = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"
        if request.path.startswith('/api/'):
            response.headers['Cache-Control'] = 'no-store'
        return response

    @app.errorhandler(ServiceError)
    def service_error(error):
        response = jsonify(error=error.message)
        if error.status == 429:
            response.headers['Retry-After'] = '60'
        return response, error.status

    @app.errorhandler(Exception)
    def unexpected(error):
        if isinstance(error, HTTPException):
            return jsonify(error=error.description), error.code
        # Avoid logging exception text or request bodies containing keys or addresses.
        app.logger.error('Request failed (%s)', type(error).__name__)
        return jsonify(error='The service could not complete this request. Please try again.'), 500

    @app.get('/api/health')
    def health():
        return jsonify(status='ok', lookup_configured=bool(service.keys['OPEN_API_KEY']))

    def body():
        if not request.is_json:
            raise ServiceError('A JSON request is required.', 415)
        data = request.get_json()
        if not isinstance(data, dict):
            raise ServiceError('A JSON object is required.', 400)
        service.admit()
        return data

    @app.post('/api/lookup')
    def lookup():
        data = body()
        query = data.get('query')
        if not isinstance(query, str) or not 2 <= len(query.strip()) <= 200:
            raise ServiceError('Enter a U.S. address or city and state (2-200 characters).', 400)
        if not service.keys['OPEN_API_KEY']:
            raise ServiceError('Representative lookup is not configured. The site operator must add the OpenStates API key.', 503)
        location = service.geocode(query.strip())
        people = service.people(location['lat'], location['lng'])
        return jsonify(location=location, people=people, coverage='OpenStates covers state legislators. Federal records appear only when supplied by the provider.')

    @app.post('/api/details')
    def details():
        data = body()
        lat, lng = coordinates(data.get('lat'), data.get('lng'))
        person = next((p for p in service.people(lat, lng) if p['id'] == data.get('id')), None)
        if person is None:
            raise ServiceError('This representative is not in the location results. Search again.', 404)
        def result(fn):
            try:
                return fn(), None
            except ServiceError as error:
                return None, error.message
        with ThreadPoolExecutor(max_workers=2) as pool:
            bill_future = pool.submit(result, lambda: service.bills(person))
            boundary, boundary_error = result(lambda: service.boundary(person, lat, lng))
            bills, bill_error = bill_future.result()
        return jsonify(bills=bills, bill_error=bill_error, boundary=boundary, boundary_error=boundary_error)

    @app.get('/')
    def index():
        if not (STATIC / 'index.html').exists():
            raise ServiceError('Frontend build is missing. Run npm run build in frontend.', 503)
        return send_from_directory(STATIC, 'index.html')

    @app.get('/<path:path>')
    def assets(path):
        return send_from_directory(STATIC, path)

    return app


if __name__ == '__main__':
    from waitress import serve
    serve(create_app(), host=os.environ.get('HOST', '127.0.0.1'), port=int(os.environ.get('PORT', '8080')), threads=8)
