import { parseDocument, DomUtils as dom } from 'htmlparser2'
import { base, prefix, lists } from './src/library.js'

export const validPart = (s) =>
  !!s && s.length < 1500 && !/[\x00-\x20/\\?#]/.test(s) && !/^(?:\.|%2e){1,2}$/i.test(s)
export function mediaURL(input, ext = /\.(mp3|flac)$/i) {
  const u = URL.parse(input)
  if (
    u?.protocol !== 'https:' ||
    u.port ||
    u.username ||
    u.password ||
    !/(^|\.)vgmtreasurechest\.com$/.test(u.hostname) ||
    !u.pathname.startsWith('/soundtracks/') ||
    !ext.test(u.pathname)
  )
    return ''
  return u.href
}
export function artworkURL(src) {
  const url = mediaURL(src, /\.(webp|png|jpe?g)$/i)
  if (!url || !/^\/soundtracks\/[^/]+\/[^/]+$/.test(new URL(url).pathname)) return ''
  return url
}
const all = (n, tag) => dom.getElementsByTagName(tag, n)
const txt = (n) => (n ? dom.textContent(n).replace(/\s+/g, ' ').trim() : '')
const path = (a) => URL.parse(a.attribs.href, base)?.pathname || ''
const img = (n) => mediaURL(all(n, 'img')[0]?.attribs.src, /\.(webp|png|jpe?g)$/i)
export function parseStreams(html) {
  const doc = parseDocument(html),
    links = {}
  for (const n of [...all(doc, 'audio'), ...all(doc, 'a')]) {
    const src = mediaURL(n.attribs.src || n.attribs.href)
    if (src) links[new URL(src).pathname.split('.').pop().toLowerCase()] = src
  }
  return links
}
export function parsePage(html, id) {
  const doc = parseDocument(html),
    root = dom.getElementById('pageContent', doc) || doc
  const albums = new Map(),
    tracks = new Map()
  for (const a of all(root, 'a')) {
    const name = txt(a),
      href = path(a)
    if (!name || !href.startsWith(prefix) || name === 'get_app') continue
    let row = a
    while (row && row.name !== 'tr') row = row.parent
    const [slug, file, extra] = href.slice(prefix.length).replace(/\/$/, '').split('/')
    if (!validPart(slug)) continue
    if (!file && slug !== id && !albums.has(slug)) {
      const cells = row ? all(row, 'td').map(txt) : []
      const album = { name, id: slug, cover: img(a) || img(row || a) }
      if (cells.length === 5 && cells[1] === name) {
        album.kind = cells[3]
        if (/^\d{4}$/.test(cells[4])) album.year = cells[4]
      }
      albums.set(slug, album)
    } else if (
      slug === id &&
      validPart(file) &&
      !extra &&
      /\.mp3$/i.test(file) &&
      row &&
      !tracks.has(file)
    ) {
      const time = all(row, 'td')
        .map(txt)
        .find((s) => /^\d{1,3}:\d\d(:\d\d)?$/.test(s))
      tracks.set(file, {
        name,
        file,
        seconds: time?.split(':').reduce((n, s) => n * 60 + Number(s), 0) || 0,
      })
    }
  }
  if (!id) return [...albums.values()]
  const folder = '/soundtracks/' + id + '/'
  const artwork = all(root, 'img').find((n) => n.attribs.src?.includes(folder))
  const original = artworkURL(artwork?.parent?.attribs?.href)
  const cover = artwork?.attribs.src
  return {
    id,
    name: txt(all(root, 'h2')[0]) || id,
    year: txt(root).match(/Year:\s*(\d{4})/)?.[1],
    original: original.includes(folder) ? original : undefined,
    cover: mediaURL(cover, /\.(png|jpe?g|webp)$/i),
    tracks: [...tracks.values()],
    related: [...albums.values()].slice(0, 20),
  }
}
export function parseCatalog(type, { html, pathname }) {
  if (pathname.startsWith(prefix)) {
    const slug = pathname.slice(prefix.length).replace(/\/$/, '')
    if (!validPart(slug)) throw Error('Invalid album')
    const album = parsePage(html, slug)
    if (!album.tracks.length) throw Error('Empty album')
    if (type === 'album') return album
    if (type === 'search') {
      const { id, name, year, cover } = album
      return { items: [{ id, name, year, cover }] }
    }
  } else if (type !== 'album') {
    const items = parsePage(html)
    if (
      type === 'search'
        ? /\bsearch-results\b/.test(html)
        : type === 'latest'
          ? items.length
          : items.length === 100
    )
      return { items }
  }
  throw Error('Unexpected catalog page')
}

export function catalogPath(type, id) {
  if (Object.hasOwn(lists, type) && !id) return lists[type]
  if (type === 'search' && id.trim() && id.length < 600)
    return '/search?search=' + encodeURIComponent(id)
  if (type === 'album' && validPart(id)) return prefix + id
  if (type === 'song') {
    const parts = id.split('/')
    if (parts.length === 2 && parts.every(validPart) && id.endsWith('.mp3')) return prefix + id
  }
  return ''
}

export function allowedRedirect(url) {
  const u = URL.parse(url)
  if (!u || u.origin !== base || u.username || u.password || !u.pathname.startsWith(prefix)) return false
  const path = u.pathname.slice(prefix.length).replace(/\/$/, '')
  return Boolean(catalogPath('album', path) || catalogPath('song', path))
}
