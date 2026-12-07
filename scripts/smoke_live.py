"""Check configured local APIs without logging keys, raw URLs, or search bodies."""
import requests
import argparse


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--chamber', choices=['senate', 'house', 'congress', 'federal-senate'], default='senate')
    args = parser.parse_args()
    base = 'http://127.0.0.1:8080'
    response = requests.post(base + '/api/lookup', json={'query': 'Detroit, MI'}, timeout=65)
    data = response.json()
    print('lookup status:', response.status_code)
    if response.status_code != 200:
        print('message:', data.get('error'))
        return 1
    print('representatives returned:', len(data['people']))
    if not data['people']:
        return 1
    person = next((p for p in data['people'] if p['chamber'] == args.chamber), None)
    if person is None:
        print('requested chamber not supplied by provider')
        return 1
    response = requests.post(base + '/api/details', json={'id': person['id'], 'lat': data['location']['lat'], 'lng': data['location']['lng']}, timeout=65)
    detail = response.json()
    print('details status:', response.status_code)
    print('bills returned:', len(detail.get('bills') or []))
    print('bill error:', detail.get('bill_error'))
    print('boundary present:', bool((detail.get('boundary') or {}).get('geometry')))
    print('boundary error:', detail.get('boundary_error') or (detail.get('boundary') or {}).get('message'))
    return int(response.status_code != 200 or bool(detail.get('bill_error')))


if __name__ == '__main__':
    raise SystemExit(main())
