import { signal, effect, computed } from '@preact/signals'
import picks from './picks.json'
import { normalize, makeMix, unique, base, prefix } from './library'
export function saved(name, initial) {
  let value
  try {
    value = JSON.parse(localStorage.getItem(name))
  } catch {}
  const state = signal(value ?? initial)
  effect(() => {
    try {
      localStorage.setItem(name, JSON.stringify(state.value))
    } catch {}
  })
  return state
}
export const lang = saved('language', 'en'),
  format = saved('format', 'flac'),
  minimum = saved('minimum', 0),
  phase = saved('phase', 'dusk'),
  season = saved('season', 'auto'),
  weather = saved('weather', 'clear'),
  motion = saved('motion', true),
  recents = saved('recent', []),
  favorites = saved('likes', []),
  heard = saved('heard', []),
  searches = saved('searches', []),
  sort = saved('sort', 'added'),
  page = signal(location.hash.slice(1) || 'home'),
  panel = signal(''),
  toast = signal(''),
  query = signal(''),
  install = signal(null),
  currentDate = signal(new Date())
const english = computed(() =>
  lang.value === 'system' ? !navigator.language.startsWith('de') : lang.value === 'en',
)
export const tr = (de, en) => (english.value ? en : de)
effect(() => (document.documentElement.lang = tr('de', 'en')))
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  install.value = e
})
window.addEventListener('appinstalled', () => (install.value = null))
setInterval(() => (currentDate.value = new Date()), 60000)
export const scene = computed(() => {
  if (phase.value !== 'auto') return phase.value
  const date = currentDate.value,
    h = date.getHours() + date.getMinutes() / 60
  const rise = [8, 7, 5, 7][Math.floor(((date.getMonth() + 1) % 12) / 3)]
  return h < rise - 0.6 || h >= 25.6 - rise
    ? 'night'
    : h < rise + 1
      ? 'dawn'
      : h >= 24 - rise
        ? 'dusk'
        : 'day'
})
let timer
export function notify(msg) {
  toast.value = msg
  clearTimeout(timer)
  timer = setTimeout(() => (toast.value = ''), 4000)
}
export function go(route) {
  panel.value = ''
  if (!route.startsWith('album/') && route !== 'search') query.value = ''
  if (route === page.value) window.scrollTo(0, 0)
  else {
    history.pushState({ kh: true }, '', '#' + route)
    page.value = route
    window.scrollTo(0, 0)
  }
}
window.addEventListener('hashchange', () => {
  panel.value = ''
  page.value = location.hash.slice(1) || 'home'
  window.scrollTo(0, 0)
})
export const seeds = picks.map(normalize),
  albums = new Map(seeds.map((d) => [d.album.id, d.album]))
const samples = saved('liveSamples', [])
try {
  localStorage.removeItem('samples')
  localStorage.removeItem('feeds')
} catch {}
export function remember(list) {
  return list.map((a) => {
    const known = albums.get(a.id)
    const album = {
      ...known,
      ...a,
      cover: a.cover || known?.cover,
      year: a.year || known?.year,
    }
    albums.set(a.id, album)
    if (albums.size > 440) albums.delete(albums.keys().next().value)
    return album
  })
}
remember([...favorites.value, ...recents.value, ...samples.value.map((s) => s.album)])
export function openAlbum(a) {
  remember([a])
  go('album/' + encodeURIComponent(a.id))
}
export async function getAlbum(id) {
  const { tracks, related, offline, ...data } = await catalog('album', id)
  const [album] = remember([data])
  const d = normalize({ ...album, tracks, related })
  if (!d.tracks.length) throw Error('empty')
  remember(d.related)
  samples.value = [
    { album: d.album, tracks: d.tracks.slice(0, 32), related: d.related.slice(0, 8) },
    ...samples.value.filter((s) => s.album.id !== data.id),
  ].slice(0, 12)
  return { ...d, offline }
}
export function recommendations() {
  const personal = samples.value.flatMap((s) => s.related).filter((a) => a.cover)
  return unique([
    ...personal.slice(0, 4),
    ...seeds.map((s) => s.album),
    ...personal.slice(4),
    ...samples.value.map((s) => s.album),
  ]).slice(0, 30)
}
let revision = 0
function daily() {
  const personal = [...favorites.value, ...recents.value]
  const all = [...samples.value, ...seeds].filter(
    (d, i, arr) => arr.findIndex((b) => b.album.id === d.album.id) === i,
  )
  const group = all.sort(
    (a, b) =>
      Number(personal.some((p) => p.id === b.album.id)) -
      Number(personal.some((p) => p.id === a.album.id)),
  )
  const first = !revision && !heard.value.length ? seeds[0].tracks[0] : null
  return makeMix(
    group.slice(0, 10),
    minimum.value,
    heard.value,
    Math.floor(Date.now() / 86400000) + revision * 739,
    first,
  )
}
export const mix = signal(daily())
let lastDay = new Date().toDateString()
effect(() => {
  const day = currentDate.value.toDateString()
  if (day !== lastDay) {
    lastDay = day
    revision = 0
    mix.value = daily()
  }
})
export function remix() {
  revision++
  mix.value = daily()
}
export async function api(endpoint, options = {}) {
  const r = await fetch('/api/' + endpoint, { signal: AbortSignal.timeout(18000), ...options })
  if (!r.ok) throw Error(String(r.status))
  return r.json()
}
export const connected = signal(false),
  sync = saved('sync', false)
window.addEventListener('message', (e) => {
  if (e.source === window && e.data?.khReady) connected.value = true
})
window.postMessage({ kh: 'ping' }, location.origin)
export function bridge(action, id) {
  const request = crypto.randomUUID()
  return new Promise((resolve, reject) => {
    const finish = (e) => {
      if (e.source !== window || e.data?.khAnswer !== request) return
      clearTimeout(timeout)
      window.removeEventListener('message', finish)
      if (e.data.error) reject(Error(e.data.error))
      else resolve(e.data.result)
    }
    const timeout = setTimeout(() => {
      window.removeEventListener('message', finish)
      reject(Error('timeout'))
    }, 30000)
    window.addEventListener('message', finish)
    window.postMessage({ kh: action, id, request }, location.origin)
  })
}
export function catalog(type, id = '', options) {
  return api(type + '?id=' + encodeURIComponent(id), options)
}
export const syncing = signal(false)
export async function syncFavorites() {
  syncing.value = true
  try {
    const list = await bridge('favorites')
    if (!Array.isArray(list)) throw Error()
    favorites.value = remember(list)
    sync.value = true
    notify(tr('Lieblinge aktualisiert', 'Favorites updated'))
  } catch {
    notify(
      tr(
        'Melde dich bei KHInsider an und bestätige den Zugriff.',
        'Sign in and confirm access on KHInsider.',
      ),
    )
  } finally {
    syncing.value = false
  }
}
export function liked(a) {
  return favorites.value.some((f) => f.id === a.id)
}
export async function like(a) {
  if (syncing.value) return
  const add = !liked(a)
  if (sync.value) {
    if (!connected.value) {
      panel.value = 'connect'
      return
    }
    syncing.value = true
    try {
      const result = await bridge(add ? 'add' : 'remove', a.id)
      if (!Array.isArray(result) || result.some((f) => f.id === a.id) !== add) throw Error()
      favorites.value = remember(result)
    } catch {
      notify(tr('Änderung bei KHInsider nicht bestätigt.', 'Change not confirmed on KHInsider.'))
    } finally {
      syncing.value = false
    }
    return
  }
  favorites.value = add ? [a, ...favorites.value] : favorites.value.filter((f) => f.id !== a.id)
}
export const albumURL = (a) => base + prefix + a.id
