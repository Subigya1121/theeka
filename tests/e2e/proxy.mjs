// Tiny dev proxy that makes a bare PostgREST look like Supabase's /rest/v1 for the real frontend.
// Auth and storage are NOT real here: /auth/v1 returns canned responses so the UI error paths can run.
import http from 'node:http'

const PORT = Number(process.env.PROXY_PORT ?? 54321)
const REST_PORT = Number(process.env.REST_PORT ?? 3001)
const ALLOW_HEADERS = 'authorization, apikey, content-type, x-client-info, x-supabase-api-version, prefer, accept-profile, content-profile, range, range-unit'

function cors(res) {
  res.setHeader('access-control-allow-origin', '*')
  res.setHeader('access-control-allow-headers', ALLOW_HEADERS)
  res.setHeader('access-control-allow-methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS')
  res.setHeader('access-control-expose-headers', 'content-range')
}
const json = (res, status, body) => { cors(res); res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)) }

http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { cors(res); res.writeHead(204); return res.end() }
  const url = req.url ?? ''
  if (url.startsWith('/rest/v1/')) {
    const headers = { ...req.headers }
    delete headers.host
    const up = http.request({ host: '127.0.0.1', port: REST_PORT, method: req.method, path: url.slice('/rest/v1'.length), headers }, (r) => {
      const out = Object.fromEntries(Object.entries(r.headers).filter(([k]) => !k.startsWith('access-control-')))
      cors(res); for (const [k, v] of Object.entries(out)) res.setHeader(k, v)
      res.writeHead(r.statusCode ?? 502); r.pipe(res)
    })
    up.on('error', () => json(res, 502, { message: 'upstream down' }))
    req.pipe(up)
    return
  }
  if (url.startsWith('/auth/v1/token')) return json(res, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials', msg: 'Invalid login credentials', code: 400 })
  if (url.startsWith('/auth/v1/signup')) return json(res, 200, { id: '11111111-1111-1111-1111-111111111111', aud: 'authenticated', role: '', email: 'new@example.com', identities: [{ id: 'x' }], user_metadata: {}, app_metadata: {}, created_at: new Date().toISOString() })
  if (url.startsWith('/auth/v1/recover')) return json(res, 200, {})
  if (url.startsWith('/auth/v1/logout')) { cors(res); res.writeHead(204); return res.end() }
  if (url.startsWith('/storage/v1/')) return json(res, 501, { message: 'storage is not available in the e2e harness' })
  json(res, 404, { message: 'not found' })
}).listen(PORT, '127.0.0.1', () => console.log(`proxy on ${PORT}`))
