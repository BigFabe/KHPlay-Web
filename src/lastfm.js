import { get, set, del } from 'idb-keyval'
import { md5 } from 'js-md5'

const encoder = new TextEncoder()
const endpoint = 'https://ws.audioscrobbler.com/2.0/'
async function save(account) {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const payload = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(JSON.stringify(account)),
  )
  await set('lastfm', { key, iv, payload })
}
async function load() {
  const { key, iv, payload } = await get('lastfm')
  return JSON.parse(
    new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, payload)),
  )
}
export const disconnect = () => del('lastfm')
export function signature(fields, secret) {
  return md5(
    Object.keys(fields)
      .sort()
      .map((k) => k + fields[k])
      .join('') + secret,
  )
}
async function call(account, method, params = {}) {
  const fields = { method, api_key: account.key, ...params }
  const body = new URLSearchParams({
    ...fields,
    api_sig: signature(fields, account.secret),
    format: 'json',
  })
  const auth = method.startsWith('auth.')
  const r = await fetch(endpoint + (auth ? '?' + body : ''), {
    method: auth ? 'GET' : 'POST',
    body: auth ? undefined : body,
    redirect: 'error',
    signal: AbortSignal.timeout(14000),
  })
  const data = await r.json()
  if (!r.ok || data.error) throw Error('Last.fm')
  return data
}
export async function begin(key, secret) {
  const { token } = await call({ key, secret }, 'auth.getToken')
  if (!token) throw Error()
  await save({ key, secret, token })
  return 'https://www.last.fm/api/auth/?' + new URLSearchParams({ api_key: key, token })
}
export async function finish() {
  const { key, secret, token } = await load()
  const { session } = await call({ key, secret }, 'auth.getSession', { token })
  await save({ key, secret, session: session.key })
  return session.name
}
export async function report(t, started, now) {
  const account = await load()
  const fields = {
    artist: t.album.artist || t.album.name,
    album: t.album.name,
    track: t.name,
    sk: account.session,
  }
  if (now) return call(account, 'track.updateNowPlaying', fields)
  const data = await call(account, 'track.scrobble', { ...fields, timestamp: String(started) })
  if (+data.scrobbles?.['@attr']?.accepted !== 1) throw Error()
}
