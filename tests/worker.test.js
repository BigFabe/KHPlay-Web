import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const sw = readFileSync('worker.js', 'utf8')
function range(request) {
  const file = new File(['fLaC1234'], 'audio')
  return runInNewContext(sw + "\ncached(file,range,'audio/flac')", {
    file,
    range: request?.match(/^bytes=(\d+)-(\d*)$/),
    Response,
    self: { addEventListener() {} },
  })
}
test('Cached audio supports whole files, seeking and bounded ranges', async () => {
  assert.equal(await range().text(), 'fLaC1234')
  const excerpt = range('bytes=0-3')
  assert.equal(excerpt.status, 206)
  assert.equal(excerpt.headers.get('content-range'), 'bytes 0-3/8')
  assert.equal(await excerpt.text(), 'fLaC')
  assert.equal(await range('bytes=4-').text(), '1234')
  assert.equal(await range('bytes=4-500').text(), '1234')
  assert.equal(range('bytes=8-').status, 416)
})

function albumWorker() {
  let now = 1700000000000
  const handlers = {},
    entries = new Map()
  const request = new Request('https://localhost/api/album?id=demo')
  const context = {
    Response,
    Date: { now: () => now },
    URL,
    files: [],
    location: new URL(request.url),
    self: {
      addEventListener(name, fn) {
        handlers[name] = fn
      },
    },
    caches: {
      async open(name) {
        assert.equal(name, 'kh-live-albums')
        return {
          keys: () => [...entries.keys()],
          put: async (key, response) => entries.set(key.url, response),
          match: (key) => entries.get(key.url)?.clone(),
          delete: (key) => entries.delete(key),
        }
      },
    },
  }
  runInNewContext(sw, context)
  function read(fetch, cache = 'default', id = 'demo') {
    context.fetch = fetch
    let response
    handlers.fetch({
      request: new Request('https://localhost/api/album?id=' + id, { cache }),
      respondWith(r) {
        response = r
      },
    })
    return response
  }
  return { read, context, entries, advance: (ms) => (now += ms) }
}
const offline = () => Promise.reject(new TypeError())
const live = (name) => () => Response.json({ name })
test('Albums skip the network for 90 days and reload on demand', async () => {
  const { read, advance } = albumWorker()
  let calls = 0
  const fetch = () => Response.json({ name: ++calls })
  assert.equal((await (await read(fetch)).json()).name, 1)
  advance(90 * 86400000 - 1)
  assert.equal((await (await read(fetch)).json()).name, 1)
  assert.equal(calls, 1)
  advance(1)
  assert.equal((await (await read(fetch)).json()).name, 2)
  assert.equal((await (await read(fetch, 'reload')).json()).name, 3)
  assert.equal((await (await read(fetch)).json()).name, 3)
  assert.equal(calls, 3)
})
test('Expired albums survive network and catalog outages without hiding 404s', async () => {
  const { read, advance, context } = albumWorker()
  assert.equal((await read(offline)).type, 'error')
  await read(live('Old'))
  advance(90 * 86400000)
  for (const fetch of [offline, () => new Response(null, { status: 502 })])
    assert.deepEqual(await (await read(fetch)).json(), { name: 'Old', offline: true })
  assert.equal((await read(() => new Response(null, { status: 404 }))).status, 404)
  assert.deepEqual(await (await read(live('New'))).json(), { name: 'New' })
  context.caches.open = () => Promise.reject(new Error('Storage disabled'))
  assert.deepEqual(await (await read(live('Live'))).json(), { name: 'Live' })
})
test('Album storage keeps at most 2,000 listings and separates album IDs', async () => {
  const { read, entries } = albumWorker()
  await read(live(0), 'default', 0)
  await read(live(1), 'default', 1)
  for (let n = 2; n < 2000; n++) entries.set('https://localhost/api/album?id=' + n, null)
  await read(live(2000), 'default', 2000)
  assert.equal(entries.size, 2000)
  assert.equal((await read(offline, 'default', 0)).type, 'error')
  assert.deepEqual(await (await read(offline, 'default', 1)).json(), { name: 1 })
})
