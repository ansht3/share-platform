import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 20,
  duration: '15s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<50'],
  },
};

const BASE_URL = __ENV.API_BASE_URL || 'http://127.0.0.1:4000';

export default function () {
  const res = http.get(
    `${BASE_URL}/v1/listings/feed?lat=40.6712&lng=-73.9818&radiusMeters=5000&limit=20`,
  );
  check(res, {
    'status is 200': (r) => r.status === 200,
    'has items array': (r) => Array.isArray(r.json('items')),
    'no PII leaked': (r) => !r.body.includes('homeLocation') && !r.body.includes('phoneHash'),
  });
  sleep(0.05);
}
