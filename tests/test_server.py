import pytest
import requests
import server


@pytest.fixture
def app():
    return server.create_app({'OPEN_API_KEY': 'test-open-key', 'CONGRESS_API_KEY': 'test-congress-key'})


@pytest.fixture
def person():
    return server.CivicService.person({'id': 'ocd-person/test', 'name': 'Test Official', 'party': 'Independent', 'current_role': {'org_classification': 'upper', 'district': '1'}, 'jurisdiction': {'id': 'ocd-jurisdiction/country:us/state:mi/government', 'name': 'Michigan'}, 'offices': [], 'other_identifiers': []})


@pytest.mark.parametrize('value', ['javascript:alert(1)', 'data:text/html,hello', '//evil.test', 'https://user:secret@example.com', None])
def test_unsafe_urls_removed(value):
    assert server.safe_url(value) is None


@pytest.mark.parametrize('lat,lng', [(None, 0), (float('nan'), 1), (91, 0), (0, 181), (True, 1)])
def test_bad_coordinates(lat, lng):
    with pytest.raises(server.ServiceError):
        server.coordinates(lat, lng)


def test_no_keys_reports_configuration():
    client = server.create_app({'OPEN_API_KEY': '', 'CONGRESS_API_KEY': ''}).test_client()
    response = client.post('/api/lookup', json={'query': 'Detroit, MI'})
    assert response.status_code == 503
    assert 'not configured' in response.json['error']


@pytest.mark.parametrize('body', [{}, {'query': ''}, {'query': 'a' * 201}, {'query': 10}, []])
def test_invalid_lookup(app, body):
    assert app.test_client().post('/api/lookup', json=body).status_code == 400


def test_lookup(app, monkeypatch, person):
    service = app.extensions['civic']
    monkeypatch.setattr(service, 'geocode', lambda q: {'lat': 42.3, 'lng': -83.0, 'name': q, 'approximate': True})
    monkeypatch.setattr(service, 'people', lambda lat, lng: [person])
    response = app.test_client().post('/api/lookup', json={'query': 'Detroit, MI'})
    assert response.status_code == 200
    assert response.json['people'][0]['name'] == 'Test Official'
    assert response.headers['Cache-Control'] == 'no-store'
    assert response.headers['X-Frame-Options'] == 'DENY'


def test_detail_partial_failure(app, monkeypatch, person):
    service = app.extensions['civic']
    monkeypatch.setattr(service, 'people', lambda *args: [person])
    def fail(_):
        raise server.ServiceError('Bills are unavailable')
    monkeypatch.setattr(service, 'bills', fail)
    monkeypatch.setattr(service, 'boundary', lambda *args: {'geometry': None, 'message': 'No boundary'})
    response = app.test_client().post('/api/details', json={'id': person['id'], 'lat': 42, 'lng': -83})
    assert response.status_code == 200
    assert response.json['bill_error'] == 'Bills are unavailable'
    assert response.json['boundary']['message'] == 'No boundary'


def test_unknown_person_rejected(app, monkeypatch):
    monkeypatch.setattr(app.extensions['civic'], 'people', lambda *args: [])
    assert app.test_client().post('/api/details', json={'id': '../../secret', 'lat': 42, 'lng': -83}).status_code == 404


def test_boundary_mismatch_not_drawn(app, person, monkeypatch):
    service = app.extensions['civic']
    monkeypatch.setattr(service, 'get', lambda *args, **kwargs: {'features': [{'properties': {'BASENAME': '9'}, 'geometry': {'type': 'Polygon', 'coordinates': []}}]})
    assert service.boundary(person, 42, -83)['geometry'] is None


def test_transport_and_error_redaction(app, person, monkeypatch):
    calls = []
    class Response:
        status_code = 200
        def json(self):
            return {'results': [], 'sponsoredLegislation': []}
    def get(url, **kwargs):
        calls.append((url, kwargs))
        return Response()
    monkeypatch.setattr(server.requests, 'get', get)
    service = app.extensions['civic']
    service.people(42, -83)
    assert calls[-1][1]['headers'] == {'X-Api-Key': 'test-open-key'}
    assert 'api_key' not in calls[-1][1]['params']
    person.update(federal=True, bioguide='A000360')
    service.bills(person)
    assert calls[-1][1]['params']['api_key'] == 'test-congress-key'
    assert calls[-1][1]['allow_redirects'] is False
    def fail(*args, **kwargs):
        raise requests.Timeout('https://upstream/?api_key=test-congress-key')
    monkeypatch.setattr(server.requests, 'get', fail)
    with pytest.raises(server.ServiceError) as exc:
        service.get('Congress.gov', 'https://example.com')
    assert 'test-congress-key' not in exc.value.message


def test_failed_requests_not_cached(app):
    service = app.extensions['civic']
    def fail():
        raise server.ServiceError('Temporary failure')
    with pytest.raises(server.ServiceError):
        service.cached('test', 600, fail)
    assert service.cached('test', 600, lambda: 'recovered') == 'recovered'


def test_global_rate_limit(app):
    service = app.extensions['civic']
    for _ in range(40):
        service.admit()
    with pytest.raises(server.ServiceError) as exc:
        service.admit()
    assert exc.value.status == 429


def test_static_cannot_serve_secrets(app):
    client = app.test_client()
    for path in ('/.streamlit/secrets.toml', '/server.py', '/api/missing', '/../../server.py'):
        assert client.get(path).status_code == 404
    assert client.post('/api/lookup', data='query=Detroit').status_code == 415


@pytest.mark.parametrize('district,expected', [('MI-13', True), ('013', True), ('MI-12', False), ('', False)])
def test_congress_district_matching(app, person, monkeypatch, district, expected):
    person.update(chamber='congress', district=district)
    feature = {'properties': {'BASENAME': '13'}, 'geometry': {'type': 'Polygon', 'coordinates': []}}
    monkeypatch.setattr(app.extensions['civic'], 'get', lambda *a, **kw: {'features': [feature]})
    assert bool(app.extensions['civic'].boundary(person, 42, -83)['geometry']) == expected


def test_senator_uses_state_boundary(app, person, monkeypatch):
    person['chamber'] = 'federal-senate'
    calls = []
    geometry = {'type': 'FeatureCollection', 'features': [{'geometry': {'type': 'Polygon', 'coordinates': []}}]}
    def get(service, url, params):
        calls.append(url)
        return geometry
    monkeypatch.setattr(app.extensions['civic'], 'get', get)
    result = app.extensions['civic'].boundary(person, 42, -83)
    assert result['geometry'] == geometry
    assert result['vintage'] == '2026 state boundaries'
    assert '/State_County/MapServer/0/query' in calls[0]


@pytest.mark.parametrize('payload', [{}, {'features': []}, {'features': [None]}, {'features': [{'geometry': None}]}])
def test_invalid_state_boundary_rejected(app, person, monkeypatch, payload):
    person['chamber'] = 'federal-senate'
    monkeypatch.setattr(app.extensions['civic'], 'get', lambda *a, **kw: payload)
    with pytest.raises(server.ServiceError):
        app.extensions['civic'].boundary(person, 42, -83)


@pytest.mark.parametrize('federal', [False, True])
@pytest.mark.parametrize('payload', [None, [], {}, {'results': [None], 'sponsoredLegislation': [None]}])
def test_invalid_bills_rejected(app, person, monkeypatch, federal, payload):
    person.update(federal=federal, bioguide='A000360')
    monkeypatch.setattr(app.extensions['civic'], 'get', lambda *a, **kw: payload)
    with pytest.raises(server.ServiceError):
        app.extensions['civic'].bills(person)
