import { accountHandler } from './account.js'
import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { parseStreams, mediaURL, artworkURL, validPart } from './catalog.js'
import { catalog, artwork, shutdown } from './queue.js'
import { base, prefix, lists } from './src/library.js'

const dev = process.argv.includes('--dev')
const port = Number(process.env.PORT || (dev ? 5173 : 4173)),
  host = process.env.HOST || '127.0.0.1'
const types = {
  js: 'text/javascript',
  css: 'text/css',
  html: 'text/html',
  png: 'image/png',
  webp: 'image/webp',
  json: 'application/json',
  ttf: 'font/ttf',
  webmanifest: 'application/manifest+json',
  txt: 'text/plain',
}
function json(res, value) {
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify(value))
}
async function resolveStreams(id) {
  // Song pages normally need only a small HTTP request, even after the browser has closed.
  const path = prefix + id
  const result = await fetch(base + path, { signal: AbortSignal.timeout(7000), redirect: 'manual' })
  if (result.ok) {
    const links = parseStreams(await result.text())
    if (links.flac || links.mp3) return links
  } else {
    await result.body?.cancel()
    if (![301, 302, 403].includes(result.status)) throw Error('Song unavailable')
  }
  return catalog('song', id)
}
const account = accountHandler()
async function serve(req, res, url) {
  const type = url.pathname.slice(5),
    id = url.searchParams.get('id') || ''
  res.setHeader('Cache-Control', 'no-store')
  if (type === 'account') return account(req, res)
  if (type === 'cover') {
    const src = artworkURL(url.searchParams.get('src'))
    if (!src) return res.writeHead(400).end()
    const bytes = await artwork(src)
    res.writeHead(200, {
      'Content-Type': 'image/webp',
      'Content-Length': bytes.length,
      'Cache-Control': 'public, max-age=604800',
    })
    return res.end(bytes)
  }
  if (type === 'audio') {
    const src = mediaURL(url.searchParams.get('src'))
    if (!src) return res.writeHead(400).end()
    const headers = {},
      range = req.headers.range
    if (range && /^bytes=\d+-\d*$/.test(range)) headers.Range = range
    const controller = new AbortController()
    res.on('close', () => controller.abort())
    const upstream = await fetch(src, { headers, redirect: 'error', signal: controller.signal })
    if (!upstream.ok) {
      await upstream.body?.cancel()
      return res.writeHead(upstream.status).end()
    }
    for (const k of ['content-length', 'content-range', 'accept-ranges'])
      if (upstream.headers.has(k)) res.setHeader(k, upstream.headers.get(k))
    res.setHeader('content-type', new URL(src).pathname.endsWith('.flac') ? 'audio/flac' : 'audio/mpeg')
    res.writeHead(upstream.status)
    return pipeline(Readable.fromWeb(upstream.body), res)
  }
  if (type === 'resolve') {
    const [slug, file, ...rest] = id.split('/')
    if (!validPart(slug) || !validPart(file) || rest.length || !file.endsWith('.mp3'))
      return res.writeHead(400).end()
    return json(res, await resolveStreams(id))
  }
  if (Object.hasOwn(lists, type)) return json(res, await catalog(type))
  if (type === 'album' && !validPart(id)) return res.writeHead(400).end()
  if (['search', 'album'].includes(type) && id.length && id.length < 600)
    return json(res, await catalog(type, id))
  res.writeHead(404).end()
}
const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  try {
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname.startsWith('/api/')) return await serve(req, res, url)
    if (vite) return vite.middlewares(req, res)
    const path = 'dist' + (url.pathname === '/' ? '/index.html' : url.pathname)
    const mime = types[path.split('.').pop()]
    const info = await stat(path).catch(() => null)
    if (!mime || !info?.isFile()) return res.writeHead(404).end()
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https://*.vgmtreasurechest.com https://vgmtreasurechest.com; connect-src 'self' https://ws.audioscrobbler.com https://api.open-meteo.com; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
    )
    res.writeHead(200, {
      'content-type': mime,
      'content-length': info.size,
      'cache-control': path.startsWith('dist/assets/')
        ? 'public,max-age=31536000,immutable'
        : 'no-cache',
    })
    await pipeline(createReadStream(path), res)
  } catch (error) {
    if (res.destroyed) return
    console.warn('KHPlay request failed', error.message.split('\n')[0])
    if (!res.headersSent) res.writeHead(502)
    res.end()
  }
})
const vite = dev
  ? await (await import('vite')).createServer({ server: { middlewareMode: true, hmr: { server } } })
  : null
server.listen(port, host, () => console.log('KHPlay http://' + host + ':' + port))

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    server.close()
    await shutdown()
    server.closeAllConnections()
    await vite?.close()
  })
}
