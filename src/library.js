export const base = 'https://downloads.khinsider.com'
export const prefix = '/game-soundtracks/album/'
export const lists = { latest: '/', charts: '/last-6-months-top-100', fresh: '/top-100-newly-added' }
export const clock = (n) => Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0')
export function unique(albums) {
  const seen = new Set()
  return albums.filter((a) => {
    if (seen.has(a.id)) return false
    seen.add(a.id)
    return true
  })
}
export const key = (t) => t.album.id + '/' + t.file
export const eligible = (t, min) => !t.seconds || t.seconds >= min
export function shuffled(items, random = Math.random) {
  const copy = items.slice()
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}
export function queueFor(tracks, first, min, shuffle) {
  const allowed = tracks.filter((t) => eligible(t, min))
  if (shuffle) return [first, ...shuffled(allowed.filter((t) => t !== first))]
  return tracks.filter((t) => t === first || eligible(t, min))
}
export function makeMix(albums, minimum, heard, seed, fixed) {
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const score = (t) =>
    !eligible(t, minimum) ? 3 : heard.includes(key(t)) ? 2 : !eligible(t, 30) ? 1 : 0
  const groups = shuffled(albums, random).map((a) =>
    shuffled(a.tracks, random).sort((a, b) => score(a) - score(b)),
  )
  const result = []
  for (let i = 0; i < 32; i++) for (const group of groups) if (group[i]) result.push(group[i])
  const mix = result.sort((a, b) => score(a) - score(b))
  if (fixed && eligible(fixed, minimum))
    return [fixed, ...mix.filter((t) => key(t) !== key(fixed))].slice(0, 32)
  return mix.slice(0, 32)
}
export function normalize({ tracks, related, ...album }) {
  return { album, tracks: tracks.map((t) => ({ ...t, album })), related: related || [] }
}

// KHInsider lists use tiny thumbnails. The file one level up is the original artwork.
export function coverSources({ cover, original }, large = false) {
  if (!cover || cover.startsWith('/')) return cover ? [cover] : []
  const regular = cover.replace('/thumbs_small/', '/thumbs/')
  const full = original || regular.replace('/thumbs/', '/')
  const sources = large ? ['/api/cover?src=' + encodeURIComponent(full)] : []
  return [...new Set([...sources, regular, cover])]
}
