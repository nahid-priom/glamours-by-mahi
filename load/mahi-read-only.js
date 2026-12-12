/**
 * k6 read-only mix for Mahi ERP staging clone.
 * DO NOT run at high concurrency against live vahqinuminrcjpussimn without approval.
 *
 * Usage (staging):
 *   k6 run -e BASE_URL=https://STAGING -e ANON_KEY=... -e ACCESS_TOKEN=... load/mahi-read-only.js
 */
import http from 'k6/http'
import { check, sleep } from 'k6'

export const options = {
  scenarios: {
    ramp: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '1m', target: 10 },
        { duration: '2m', target: 10 },
        { duration: '1m', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<2000'],
  },
}

const base = __ENV.BASE_URL
const anon = __ENV.ANON_KEY
const token = __ENV.ACCESS_TOKEN

function rpc(name, body) {
  const res = http.post(`${base}/rest/v1/rpc/${name}`, JSON.stringify(body || {}), {
    headers: {
      apikey: anon,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
  })
  check(res, { [`${name} status 2xx`]: (r) => r.status >= 200 && r.status < 300 })
  return res
}

export default function () {
  rpc('get_dashboard_overview', {
    p_branch_id: null,
    p_date_from: null,
    p_date_to: null,
  })
  sleep(0.5)
  rpc('get_sales_report_summary', {
    p_date_from: new Date(Date.now() - 7 * 864e5).toISOString(),
    p_date_to: new Date().toISOString(),
    p_branch_id: null,
    p_customer_id: null,
    p_salesperson_id: null,
    p_channel: null,
    p_search: null,
  })
  sleep(0.5)
  rpc('get_party_due_report', {
    p_party_type: 'customer',
    p_search: null,
    p_page: 1,
    p_page_size: 30,
  })
  sleep(1)
}
