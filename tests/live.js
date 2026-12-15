import assert from 'node:assert/strict'
const base = process.env.KHPLAY_URL || 'http://localhost:4173'
async function get(type, id = '') {
  const response = await fetch(base + '/api/' + type + '?id=' + encodeURIComponent(id))
  assert.equal(response.status, 200, type + ' ' + id)
  const data = await response.json()
  console.log(type, id, (data.items || data.tracks)?.length ?? Object.keys(data))
  return data
}
const { items } = await get('search', 'silksong')
assert.ok(items.some((a) => Number(a.year) > 2024))
const album = await get('album', 'hollow-knight-silksong-2025')
assert.ok(album.tracks.length > 0)
assert.ok(album.original)
const cover = await fetch(base + '/api/cover?src=' + encodeURIComponent(album.original))
assert.equal(cover.status, 200)
assert.equal(cover.headers.get('content-type'), 'image/webp')
const { default: sharp } = await import('sharp')
const { width, height } = await sharp(await cover.arrayBuffer()).metadata()
assert.equal(width, 720)
assert.equal(height, 720)
console.log('Silksong', width, height, cover.headers.get('content-length'), 'bytes')
const stardew = await get('album', 'stardew-valley-original-soundtrack-2018')
assert.ok(stardew.tracks.length >= 77)
const streams = await get('resolve', stardew.id + '/' + stardew.tracks[0].file)
for (const fmt of ['flac', 'mp3']) {
  assert.ok(streams[fmt])
  const audio = await fetch(base + '/api/audio?src=' + encodeURIComponent(streams[fmt]), {
    headers: { Range: 'bytes=0-3' },
  })
  assert.equal(audio.status, 206)
  const bytes = await audio.arrayBuffer()
  assert.equal(bytes.byteLength, 4)
  if (fmt === 'flac') assert.equal(Buffer.from(bytes).toString(), 'fLaC')
}
assert.ok((await get('latest')).items.length)
for (const type of ['charts', 'fresh']) assert.equal((await get(type)).items.length, 100)
assert.equal((await get('search', 'never_khplay_found_123456789xyz')).items.length, 0)
