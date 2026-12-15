import sharp from 'sharp'

// Only one original is decoded at a time. Never keep a gallery of decoded images on the server.
sharp.cache(false)
sharp.concurrency(1)
const maxBytes = 24 * 1024 * 1024

async function resize(src) {
  const response = await fetch(src, { redirect: 'error', signal: AbortSignal.timeout(9000) })
  if (!response.ok || Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel()
    throw Error('Artwork unavailable')
  }
  const chunks = []
  let length = 0
  for await (const chunk of response.body) {
    length += chunk.byteLength
    if (length > maxBytes) throw Error('Artwork too large')
    chunks.push(chunk)
  }
  const input = sharp(Buffer.concat(chunks, length), { limitInputPixels: 36000000 })
  const { format } = await input.metadata()
  if (!['png', 'jpeg', 'webp'].includes(format)) throw Error('Unsupported artwork')
  return input
    .autoOrient()
    .resize(720, 720, { withoutEnlargement: true })
    .webp({ quality: 89, smartSubsample: true })
    .toBuffer()
}

process.on('message', async ({ id }) => {
  try {
    const data = await resize(id)
    if (process.connected) process.send({ data })
  } catch {
    if (process.connected) process.send({ error: 'Cover unavailable' })
  }
})
