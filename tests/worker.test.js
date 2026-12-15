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

test('Album data is network first, with a labeled local copy only on network errors', async () => {
  const handlers = {},
    entries = new Map()
  const request = new Request('https://localhost/api/album?id=demo')
  const context = {
    Response,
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
          put: async (key, response) => entries.set(key, response),
          match: (key) => entries.get(key)?.clone(),
        }
      },
    },
  }
  runInNewContext(sw, context)
  function read(fetch) {
    context.fetch = fetch
    let response
    handlers.fetch({
      request,
      respondWith(r) {
        response = r
      },
    })
    return response
  }
  const offline = () => Promise.reject(new TypeError())
  assert.equal((await read(offline)).type, 'error')
  for (const name of ['Old', 'New']) {
    assert.deepEqual(await (await read(() => Response.json({ name }))).json(), { name })
  }
  assert.equal((await read(() => new Response(null, { status: 502 }))).status, 502)
  assert.deepEqual(await (await read(offline)).json(), { name: 'New', offline: true })
  context.caches.open = () => Promise.reject(new Error('Storage disabled'))
  assert.deepEqual(await (await read(() => Response.json({ name: 'Live' }))).json(), { name: 'Live' })
})
