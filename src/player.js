import { signal, effect, computed } from '@preact/signals'
import { api, saved, tr, minimum, format, recents, heard, mix, notify } from './store'
import { eligible, key, queueFor, unique, coverSources } from './library'
export const audio = new Audio(),
  volume = saved('volume', 0.7),
  shuffle = saved('shuffle', false),
  repeat = saved('repeat', 0),
  current = signal(mix.value[0]),
  queue = signal(mix.value),
  status = signal('idle'),
  position = signal(0),
  duration = signal(0),
  actual = signal(''),
  playing = computed(() => status.value === 'playing'),
  cacheSize = saved('cache', 4096)
// Chrome may seek past embedded artwork during FLAC probing. Use the same
// request mode for the service worker's streamed and ranged responses.
audio.crossOrigin = 'anonymous'
let original = mix.value,
  request = 0,
  alternatives = [],
  resumeAt = 0,
  wasPlaying = false
let sent = false,
  started = 0,
  elapsed = 0,
  since = 0
const links = saved('streams', {})
export const lastUser = saved('lastUser', ''),
  scrobble = saved('scrobble', false),
  lastResult = saved('lastResult', '')
function report(now) {
  if (lastUser.value && scrobble.value) {
    const t = current.value,
      timestamp = started
    import('./lastfm')
      .then((m) => m.report(t, timestamp, now))
      .then(() => {
        if (!now) lastResult.value = t.name
      })
      .catch(() => (lastResult.value = '!'))
  }
}
function count() {
  if (since) elapsed += (performance.now() - since) / 1000
  since = audio.paused || audio.seeking || audio.readyState < 3 ? 0 : performance.now()
  if (!sent && duration.value > 30 && elapsed >= Math.min(240, duration.value / 2)) {
    sent = true
    report(false)
  }
}
export function cacheMessage(action) {
  navigator.serviceWorker?.controller?.postMessage({ action, limit: cacheSize.value })
}
effect(() => {
  audio.volume = volume.value
})
effect(() => {
  if ('mediaSession' in navigator)
    navigator.mediaSession.playbackState = playing.value
      ? 'playing'
      : status.value === 'idle'
        ? 'none'
        : 'paused'
})
effect(() => {
  const tracks = mix.value
  if (status.peek() === 'idle') {
    position.value = 0
    original = tracks
    current.value = tracks[0]
    queue.value = queueFor(tracks, tracks[0], minimum.peek(), shuffle.peek())
  }
})
effect(() => {
  cacheSize.value
  cacheMessage('limit')
})
function fail() {
  status.value = 'error'
  since = 0
  notify(
    tr(
      'Stream nicht verfügbar. Erneut abspielen oder weiterschalten.',
      'Stream unavailable. Retry or skip this track.',
    ),
  )
}
function source() {
  const next = alternatives.shift()
  if (!next) {
    fail()
    return
  }
  const [fmt, src] = next
  actual.value = fmt
  audio.src = '/api/audio?src=' + encodeURIComponent(src)
  const ticket = request
  if (wasPlaying)
    audio.play().catch((e) => {
      if (ticket !== request || e.name === 'AbortError' || audio.error) return
      if (e.name === 'NotAllowedError') status.value = 'paused'
      else fail()
    })
}
async function load(t, offset = 0, play = true, refresh = false) {
  const ticket = ++request
  alternatives = []
  audio.pause()
  audio.removeAttribute('src')
  audio.load()
  since = 0
  resumeAt = offset
  wasPlaying = play
  position.value = offset
  duration.value = t.seconds || 0
  actual.value = ''
  current.value = t
  status.value = 'loading'
  const id = key(t)
  try {
    let data = !refresh && links.value[id]
    if (!data) {
      data = await api('resolve?id=' + encodeURIComponent(id))
      links.value = Object.fromEntries([
        ...Object.entries(links.value)
          .filter(([k]) => k !== id)
          .slice(-499),
        [id, data],
      ])
    }
    if (ticket !== request) return
    alternatives = [format.value, format.value === 'mp3' ? 'flac' : 'mp3']
      .filter((f) => data[f])
      .map((f) => [f, data[f]])
    source()
  } catch {
    if (ticket === request) fail()
  }
}
export function start(tracks, first) {
  const allowed = tracks.filter((t) => eligible(t, minimum.value))
  first ??= shuffle.value ? allowed[Math.floor(Math.random() * allowed.length)] : allowed[0]
  if (!first) {
    notify(
      tr(
        'Alle Titel sind kürzer als deine Mindestlänge. Wähle einen einzelnen Titel.',
        'All tracks are too short. Choose a track manually.',
      ),
    )
    return
  }
  original = tracks
  queue.value = queueFor(tracks, first, minimum.value, shuffle.value)
  choose(first)
}
function choose(t) {
  if (!t) return
  since = 0
  started = 0
  elapsed = 0
  sent = false
  load(t)
}
export function changeFormat(f) {
  if (format.value === f) return
  format.value = f
  if (['playing', 'loading', 'paused'].includes(status.value))
    load(current.value, position.value, status.value !== 'paused')
}
export function reorder() {
  queue.value = queueFor(original, current.value, minimum.value, shuffle.value)
}
export function toggleShuffle() {
  shuffle.value = !shuffle.value
  reorder()
}
export function jump(t) {
  if (!queue.value.includes(t)) return
  queue.value = queue.value.filter((x) => x === t || eligible(x, minimum.value))
  choose(t)
}
export function step(delta, automatic = false) {
  if (delta < 0 && audio.currentTime > 4) {
    seek(0)
    return
  }
  if (automatic && repeat.value === 2) {
    choose(current.value)
    return
  }
  const list = queue.value,
    i = list.indexOf(current.value) + delta
  if (
    automatic &&
    i >= list.length &&
    (!repeat.value || !list.some((t) => eligible(t, minimum.value)))
  ) {
    status.value = 'ended'
    return
  }
  jump(list[(i + list.length) % list.length])
}
export function seek(n) {
  if (audio.src && audio.readyState) {
    audio.currentTime = n
    position.value = n
  } else {
    position.value = n
    resumeAt = n
  }
}
export function toggle() {
  if (status.value === 'loading' || playing.value) {
    wasPlaying = false
    audio.pause()
    status.value = 'paused'
    return
  }
  if (status.value === 'paused' && audio.src) {
    wasPlaying = true
    audio.play().catch(fail)
    return
  }
  if (status.value === 'ended') {
    choose(current.value)
    return
  }
  load(current.value, status.value === 'idle' ? position.value : 0, true, status.value === 'error')
}
audio.onloadedmetadata = () => {
  if (Number.isFinite(audio.duration)) duration.value = audio.duration
  if (resumeAt) audio.currentTime = Math.min(resumeAt, duration.value)
  resumeAt = 0
  if (!wasPlaying) status.value = 'paused'
}
audio.ontimeupdate = () => {
  if (audio.readyState) {
    position.value = audio.currentTime
    count()
  }
}
audio.onseeking = audio.onwaiting = () => {
  count()
  since = 0
}
audio.onpause = () => {
  count()
  since = 0
  if (audio.paused && !audio.error && !audio.ended && playing.value) {
    status.value = 'paused'
    wasPlaying = false
  }
}
audio.onended = () => {
  count()
  since = 0
  step(1, true)
}
audio.onerror = () => {
  if (!audio.error || !audio.src) return
  resumeAt = position.value
  source()
}
audio.onplaying = () => {
  wasPlaying = true
  status.value = 'playing'
  const t = current.value,
    a = t.album
  if (!started) {
    started = Math.floor(Date.now() / 1000)
    recents.value = unique([a, ...recents.value]).slice(0, 50)
    heard.value = [key(t), ...heard.value.filter((k) => k !== key(t))].slice(0, 100)
    report(true)
  }
  since = performance.now()
  if ('mediaSession' in navigator)
    navigator.mediaSession.metadata = new MediaMetadata({
      title: t.name,
      artist: a.artist || a.name,
      album: a.name,
      artwork: coverSources(a, true).map((src) => ({ src })),
    })
}
if ('mediaSession' in navigator) {
  const actions = {
    play: () => {
      if (!playing.value) toggle()
    },
    pause: () => audio.pause(),
    nexttrack: () => step(1),
    previoustrack: () => step(-1),
    seekto: (e) => seek(e.seekTime),
    seekforward: (e) => seek(position.value + (e.seekOffset || 10)),
    seekbackward: (e) => seek(Math.max(0, position.value - (e.seekOffset || 10))),
  }
  for (const [name, fn] of Object.entries(actions))
    try {
      navigator.mediaSession.setActionHandler(name, fn)
    } catch {}
}
