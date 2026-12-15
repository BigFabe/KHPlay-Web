import { randomBytes } from 'node:crypto'
import { request } from 'node:http'
import { validPart } from './catalog.js'
import { privatePage } from './queue.js'

export async function readBody(req, limit) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw Error()
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString())
}

function run(input) {
  const socketPath = process.env.CATALOG_SOCKET
  if (!socketPath) return privatePage(input)
  return new Promise((resolve, reject) => {
    const req = request(
      { socketPath, path: '/account', method: 'POST', signal: AbortSignal.timeout(32000) },
      async (res) => {
        try {
          if (res.statusCode !== 200) throw Error()
          resolve(await readBody(res, 4 * 1024 * 1024))
        } catch {
          res.destroy()
          reject(Error())
        }
      },
    )
    req.on('error', reject)
    req.end(JSON.stringify(input))
  })
}

const lifetime = 24 * 60 * 60 * 1000
export function accountHandler(visit = run) {
  // The token is opaque. Upstream cookies never leave the server.
  const sessions = new Map()
  let busy = false
  let nextLogin = 0
  setInterval(() => {
    for (const [key, session] of sessions) if (session.expires <= Date.now()) sessions.delete(key)
  }, 60000).unref()
  return async (req, res) => {
    const stop = (code) => res.writeHead(code).end()
    if (req.method !== 'POST') return stop(405)
    const { origin, host, cookie = '' } = req.headers
    const secure = origin === 'https://' + host
    if (
      (!secure && !(origin === 'http://' + host && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host))) ||
      req.headers['content-type'] !== 'application/json' ||
      req.headers['sec-fetch-site'] !== 'same-origin'
    )
      return stop(403)
    let input
    try {
      input = await readBody(req, 8192)
    } catch {
      return stop(400)
    }
    const { action, id, username, password } = input || {}
    const login = action === 'login'
    if (login) {
      if (typeof username !== 'string' || !username.trim() || typeof password !== 'string' || !password)
        return stop(400)
    } else if (
      !['favorites', 'logout', 'status'].includes(action) &&
      (!['add', 'remove'].includes(action) || typeof id !== 'string' || !validPart(id))
    )
      return stop(400)
    const token = cookie.match(/(?:^|; *)kh_session=([\da-f]{64})(?:;|$)/)?.[1]
    const session = sessions.get(token)
    const active = session?.origin === origin && session.expires > Date.now()
    const issue = (value) =>
      res.setHeader(
        'Set-Cookie',
        'kh_session=' +
          value +
          '; Path=/api/account; HttpOnly; SameSite=Strict' +
          (secure ? '; Secure' : '') +
          (!value ? '; Max-Age=0' : ''),
      )
    res.setHeader('Content-Type', 'application/json')
    if (action === 'logout') {
      if (active) sessions.delete(token)
      issue('')
      return res.end('{}')
    }
    if (!login && !active) return stop(401)
    if (action === 'status') return res.end('{}')
    if (busy || (login && (sessions.size >= 64 || Date.now() < nextLogin))) return stop(429)
    busy = true
    try {
      if (login) nextLogin = Date.now() + 5000
      const result = await visit(
        login ? { action, username, password } : { action, id, cookies: session.cookies },
      )
      if (result.expired) {
        if (!login) sessions.delete(token)
        return stop(401)
      }
      if (result.verification) return stop(422)
      if (!Array.isArray(result.items) || !Array.isArray(result.cookies)) return stop(502)
      if (login) {
        const key = randomBytes(32).toString('hex')
        if (active) sessions.delete(token)
        sessions.set(key, { origin, cookies: result.cookies, expires: Date.now() + lifetime })
        issue(key)
      } else {
        if (!sessions.has(token)) return stop(401)
        session.cookies = result.cookies
      }
      res.end(JSON.stringify({ items: result.items }))
    } catch {
      return stop(502)
    } finally {
      busy = false
    }
  }
}
