import test from 'node:test'
import assert from 'node:assert/strict'
import {
  allowedRedirect,
  catalogPath,
  parsePage,
  parseStreams,
  mediaURL,
  artworkURL,
  parseCatalog,
  validPart,
} from '../catalog.js'
import { prefix } from '../src/library.js'
const host = 'https://nu.vgmtreasurechest.com/soundtracks/'
test('Public album parser keeps encoded filenames, ignores related song links and duplicates', () => {
  const markup = `<div id="pageContent"><h2>Music &amp; More</h2>Year: 2005
  <img src="${host}demo/thumbs/cover.jpg">
  <table><tr><td><a href="${prefix}demo/01%2520a+b.mp3">A &amp; B</a></td><td>1:03:09</td><td><a href="${prefix}demo/01%2520a+b.mp3">get_app</a></td></tr></table>
  <a href="${prefix}other">Other album</a><a href="${prefix}other">Other album</a></div>`
  const a = parsePage(markup, 'demo')
  assert.equal(a.name, 'Music & More')
  assert.equal(a.year, 2005 + '')
  assert.equal(a.related.length, 1)
  assert.deepEqual(a.tracks, [{ name: 'A & B', file: '01%2520a+b.mp3', seconds: 3789 }])
  assert.equal(a.cover, host + 'demo/thumbs/cover.jpg')
})
test('Stream allowlist is limited to the music host and media paths', () => {
  const sample = host + 'demo/hash/01.mp3'
  assert.deepEqual(parseStreams(`<audio src="${sample}"></audio><a href="${sample}.flac">FLAC</a>`), {
    mp3: sample,
    flac: sample + '.flac',
  })
  assert.equal(mediaURL('https://notvgmtreasurechest.com/soundtracks/file.mp3'), '')
  assert.equal(mediaURL('https://vgmtreasurechest.com@example.com/soundtracks/a.mp3'), '')
  assert.equal(mediaURL('https://vgmtreasurechest.com/elsewhere/a.mp3'), '')
  for (const s of ['../test', '..', '%2e%2E', 'a?b', 'c\\d']) assert.ok(!validPart(s))
})
test('Search preserves KHInsider order, release year and edition for duplicate titles', () => {
  const html =
    '<div class="album-catalog search-results"><table>' +
    ['Soundtrack', 'Gamerip']
      .map(
        (kind, i) => `<tr>
      <td><img src="${host}demo${i}/thumbs_small/cover.jpg"></td>
      <td><a href="${prefix}demo${i}">Demo</a></td><td>Windows</td><td>${kind}</td><td>2026</td></tr>`,
      )
      .join('') +
    '</table></div>'
  const { items } = parseCatalog('search', { html, pathname: '/search' })
  assert.deepEqual(
    items.map((a) => [a.id, a.name, a.kind, a.year]),
    [
      ['demo0', 'Demo', 'Soundtrack', '2026'],
      ['demo1', 'Demo', 'Gamerip', '2026'],
    ],
  )
  assert.equal(items[1].cover, host + 'demo1/thumbs_small/cover.jpg')
})
test('Search redirects return the canonical album, without unrelated recommendations', () => {
  const html = `<h2>One</h2><table><tr><td><a href="${prefix}one/song.mp3">First</a></td></tr>
  <tr><td><a href="${prefix}two"><img src="${host}two/a.jpg">Two</a></td>
  <td><a href="${prefix}three"><img src="${host}three/b.jpg">Three</a></td></tr></table>`
  const page = { html, pathname: prefix + 'one' }
  assert.deepEqual(
    parseCatalog('search', page).items.map((a) => a.id),
    ['one'],
  )
  const album = parseCatalog('album', page)
  assert.equal(album.tracks[0].name, 'First')
  assert.equal(album.related[1].cover, host + 'three/b.jpg')
})
test('Only a real results page can return zero albums. Errors never load a fallback', () => {
  for (const type of ['album', 'search', 'charts', 'fresh', 'latest'])
    assert.throws(() =>
      parseCatalog(type, {
        html: '<title>Unavailable</title>',
        pathname: type === 'album' ? prefix + 'test' : '/search',
      }),
    )
  assert.deepEqual(
    parseCatalog('search', { html: '<div class="search-results"></div>', pathname: '/search' }),
    { items: [] },
  )
})
test('The cover belongs to this album and the resize endpoint accepts original images only', () => {
  const full = host + 'demo/front%20cover.png'
  const thumb = host + 'demo/thumbs/cover.png'
  const markup = (url) => `<a href="${url}"><img src="${thumb}"></a>`
  assert.equal(parsePage(markup(full), 'demo').original, full)
  assert.equal(parsePage(markup(host + 'other/cover.jpg'), 'demo').original, undefined)
  assert.equal(artworkURL(full), full)
  for (const src of [
    thumb,
    host + 'demo/file.mp3',
    'https://example.com/soundtracks/demo/cover.jpg',
    host + 'demo/test.svg',
  ])
    assert.equal(artworkURL(src), '')
})

test('Only public catalog requests and same-origin album redirects are allowed', () => {
  const origin = 'https://downloads.khinsider.com'
  assert.equal(catalogPath('search', 'A & B'), '/search?search=A%20%26%20B')
  assert.equal(catalogPath('song', 'one/02%2520track.mp3'), prefix + 'one/02%2520track.mp3')
  for (const [type, id] of [
    ['album', '../private'],
    ['song', 'x/song.mp3/extra'],
    ['latest', 'extra'],
    ['toString', ''],
    ['search', '   '],
    ['url', 'https://example.com'],
  ])
    assert.equal(catalogPath(type, id), '')
  assert.ok(allowedRedirect(origin + prefix + 'one'))
  assert.ok(allowedRedirect(origin + prefix + 'one/song.mp3'))
  for (const url of [
    'http://downloads.khinsider.com' + prefix + 'one',
    origin + '/cp/favorites',
    origin + prefix + '%2e%2e',
    origin + '.example.org' + prefix + 'one',
    'https://127.0.0.1/' + prefix + 'one',
  ])
    assert.equal(allowedRedirect(url), false)
})
