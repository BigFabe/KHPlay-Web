import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer, request } from 'node:http'
import { accountHandler } from '../account.js'

async function setup(t, visit) {
  const server = createServer(accountHandler(visit))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  return (data, headers = {}) =>
    new Promise((resolve, reject) => {
      const req = request(
        {
          hostname: '127.0.0.1',
          port: server.address().port,
          method: 'POST',
          headers: {
            host: 'music.test',
            origin: 'https://music.test',
            'sec-fetch-site': 'same-origin',
            'content-type': 'application/json',
            ...headers,
          },
        },
        async (res) => {
          let body = ''
          for await (const part of res) body += part
          resolve({ status: res.statusCode, body, cookie: res.headers['set-cookie']?.[0] })
        },
      )
      req.on('error', reject)
      req.end(JSON.stringify(data))
    })
}
const login = { action: 'login', username: 'demo', password: 'example' }
test('Account actions require a same-origin request and a private session', async (t) => {
  const send = await setup(t, () => assert.fail())
  assert.equal((await send(login, { origin: 'https://other.test' })).status, 403)
  assert.equal((await send(login, { origin: 'http://music.test' })).status, 403)
  assert.equal((await send(login, { 'sec-fetch-site': 'cross-site' })).status, 403)
  assert.equal((await send({ action: 'add', id: '../test' })).status, 400)
  assert.equal((await send({ action: 'favorites' })).status, 401)
})
test('Keep KHInsider cookies server-side, isolate origins and revoke on logout', async (t) => {
  const calls = []
  const cookies = [{ name: 'example', value: 'private' }]
  const send = await setup(t, (input) => {
    calls.push(input)
    return { cookies, items: [{ id: 'one' }] }
  })
  const result = await send(login)
  assert.equal(result.status, 200)
  assert.match(result.cookie, /HttpOnly; SameSite=Strict; Secure/)
  assert.deepEqual(JSON.parse(result.body), { items: [{ id: 'one' }] })
  const headers = { cookie: result.cookie.split(';')[0] }
  assert.equal((await send({ action: 'status' }, headers)).status, 200)
  assert.equal(
    (
      await send(
        { action: 'favorites' },
        { ...headers, host: 'other.test', origin: 'https://other.test' },
      )
    ).status,
    401,
  )
  assert.equal((await send({ action: 'add', id: 'one' }, headers)).status, 200)
  assert.deepEqual(calls, [login, { action: 'add', id: 'one', cookies }])
  assert.match((await send({ action: 'logout' }, headers)).cookie, /Max-Age=0/)
  assert.equal((await send({ action: 'favorites' }, headers)).status, 401)
})
test('Authentication errors never echo account data or issue a session', async (t) => {
  const send = await setup(t, () => {
    throw Error('private')
  })
  assert.deepEqual(await send(login), { status: 502, body: '', cookie: undefined })
  assert.equal((await send(login)).status, 429)
})
