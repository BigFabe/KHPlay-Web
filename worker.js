// The app shell is separate from the user-controlled disk budget for audio.
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      await (await caches.open(version)).addAll(files)
      await self.skipWaiting()
    })(),
  ),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter((k) => k === 'kh-albums' || (k.startsWith('khplay-') && k !== version))
          .map((k) => caches.delete(k)),
      )
      await self.clients.claim()
    })(),
  ),
)

const directory = async () =>
  (await navigator.storage.getDirectory()).getDirectoryHandle('audio', { create: true })
const settings = async () => caches.open('kh-audio-settings')
let budget,
  epoch = 0
async function getLimit() {
  if (budget === undefined) {
    const row = await (await settings()).match('/limit')
    budget ??= row ? Number(await row.text()) : 4096
  }
  return budget * 1048576
}
async function trim(clear = false) {
  const dir = await directory(),
    rows = [],
    limit = clear ? 0 : await getLimit()
  let bytes = 0
  for await (const [name, entry] of dir) {
    if (!/^[a-f0-9]{64}$/.test(name) || writing.has(name)) continue
    const file = await entry.getFile().catch(() => null)
    if (!file) continue
    rows.push({ name, time: file.lastModified, size: file.size })
    bytes += file.size
  }
  for (const row of rows.sort((a, b) => a.time - b.time)) {
    if (bytes <= limit && row.size > 0) continue
    try {
      await dir.removeEntry(row.name)
      bytes -= row.size
    } catch {}
  }
  for (const client of await self.clients.matchAll()) client.postMessage({ bytes })
}
self.addEventListener('message', (event) =>
  event.waitUntil(
    (async () => {
      const { action, limit } = event.data
      if (action === 'limit' && Number.isInteger(limit) && limit >= 0 && limit <= 32768) {
        budget = limit
        await (await settings()).put('/limit', new Response(String(limit)))
      }
      if (action === 'clear') epoch++
      await trim(action === 'clear')
    })(),
  ),
)

function cached(file, range, type) {
  let start = 0,
    end = file.size - 1
  if (range) {
    start = Number(range[1])
    if (range[2]) end = Math.min(end, Number(range[2]))
    if (start > end)
      return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + file.size } })
  }
  const headers = {
    'Content-Type': type,
    'Accept-Ranges': 'bytes',
    'Content-Length': String(end - start + 1),
  }
  if (range) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + file.size
  return new Response(file.slice(start, end + 1), { status: range ? 206 : 200, headers })
}
const writing = new Set()
async function stream(request, url) {
  const range = request.headers.get('range')?.match(/^bytes=(\d+)-(\d*)$/)
  if (request.headers.has('range') && !range) return fetch(request)
  const dir = await directory().catch(() => null)
  if (!dir || !(await getLimit())) return fetch(request)
  const name = Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(url.href))),
    (n) => n.toString(16).padStart(2, '0'),
  ).join('')
  const handle = await dir.getFileHandle(name).catch(() => null)
  const file = await handle?.getFile().catch(() => null)
  if (file?.size)
    return cached(
      file,
      range,
      url.searchParams.get('src')?.endsWith('.flac') ? 'audio/flac' : 'audio/mpeg',
    )
  const response = await fetch(request)
  const length = Number(response.headers.get('content-length'))
  const complete =
    response.status === 200 ||
    response.headers.get('content-range') === 'bytes 0-' + (length - 1) + '/' + length
  if (!complete || !length || length > (await getLimit()) || writing.has(name)) return response
  const generation = epoch
  writing.add(name)
  let writer
  try {
    writer = await (await dir.getFileHandle(name, { create: true })).createWritable()
  } catch {
    writing.delete(name)
    return response
  }
  const reader = response.body.getReader()
  let received = 0
  async function close(commit) {
    try {
      if (commit && generation === epoch && writer) await writer.close()
      else await writer?.abort()
    } catch {
    } finally {
      writing.delete(name)
    }
    await trim().catch(() => {})
  }
  // Await each disk write before pulling another chunk. No tee or in-memory track blobs.
  const body = new ReadableStream({
    async pull(controller) {
      try {
        const { done, value } = await reader.read()
        if (done) {
          await close(received === length)
          controller.close()
          return
        }
        received += value.byteLength
        if (writer)
          try {
            await writer.write(value)
          } catch {
            await writer.abort().catch(() => {})
            writer = null
          }
        controller.enqueue(value)
      } catch (e) {
        await close(false)
        controller.error(e)
      }
    },
    async cancel() {
      await reader.cancel().catch(() => {})
      await close(false)
    },
  })
  return new Response(body, { status: response.status, headers: response.headers })
}
self.addEventListener('fetch', (event) => {
  const request = event.request,
    u = new URL(request.url)
  if (u.origin !== location.origin || request.method !== 'GET') return
  if (u.pathname === '/api/audio') event.respondWith(stream(request, u))
  else if (files.includes(u.pathname))
    event.respondWith(
      caches.open(version).then(async (c) => (await c.match(u.pathname)) || fetch(request)),
    )
  else if (u.pathname === '/api/album')
    event.respondWith(
      (async () => {
        let response
        try {
          response = await fetch(request)
        } catch {
          const saved = await (await caches.open('kh-live-albums')).match(request)
          if (!saved) return Response.error()
          return Response.json({ ...(await saved.json()), offline: true })
        }
        if (response.ok) {
          try {
            const c = await caches.open('kh-live-albums')
            await c.put(request, response.clone())
            const keys = await c.keys()
            for (const key of keys.slice(0, -50)) await c.delete(key)
          } catch {
            // Storage can be full or disabled. A successful live response still wins.
          }
        }
        return response
      })(),
    )
})
