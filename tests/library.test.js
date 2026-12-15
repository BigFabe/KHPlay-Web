import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { clock, key, coverSources, normalize, makeMix, queueFor, eligible } from '../src/library.js'
import { signature } from '../src/lastfm.js'
import picks from '../src/picks.json' with { type: 'json' }
const seeds = picks.map(normalize)
test('Mix has no duplicate tracks and keeps its first track in shuffle', () => {
  const first = seeds[0].tracks[0]
  const tracks = makeMix(seeds, 30, [], 456, first)
  assert.equal(tracks.length, 32)
  assert.equal(new Set(tracks.map(key)).size, 32)
  assert.ok(tracks.every((t) => eligible(t, 30)))
  assert.equal(tracks[0], first)
  assert.equal(queueFor(tracks, first, 30, true)[0], first)
  assert.deepEqual(makeMix(seeds, 30, [], 456, first), tracks)
  assert.notDeepEqual(makeMix(seeds, 30, [], 1, null), tracks)
})
test('Minimum length allows a manual exception and handles unknown durations', () => {
  const songs = [{ seconds: 9 }, { seconds: 1 }, { seconds: 30 }, { seconds: 0 }]
  assert.deepEqual(queueFor(songs, songs[0], 30, false), [songs[0], songs[2], songs[3]])
  assert.equal(clock(65), '1:05')
})
test('Last.fm signature sorts UTF-8 fields and appends the secret', () => {
  assert.equal(
    signature({ z: '音', a: 'ö' }, 'secret'),
    createHash('md5').update('aöz音secret').digest('hex'),
  )
})
test('Large covers use originals and fall back to smaller previews', () => {
  const base = 'https://nu.vgmtreasurechest.com/soundtracks/demo/'
  const cover = base + 'thumbs_small/A%20B.png'
  const regular = base + 'thumbs/A%20B.png'
  const original = base + 'A%20B.png'
  assert.deepEqual(coverSources({ cover }, true), [
    '/api/cover?src=' + encodeURIComponent(original),
    regular,
    cover,
  ])
  assert.deepEqual(coverSources({ cover }), [regular, cover])
  assert.deepEqual(coverSources({ cover: '/covers/one.webp' }, true), ['/covers/one.webp'])
})
