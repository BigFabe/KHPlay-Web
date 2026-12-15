import { readBody } from './account.js'
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { unlink, writeFile } from 'node:fs/promises'
import { localCatalog, privatePage, shutdown } from './queue.js'
import { catalogPath } from './catalog.js'

const socket = process.env.CATALOG_SOCKET
if (!socket) throw Error('Missing socket path')
// The browser reads this volume without access to the player socket.
if (process.env.BROWSER_TOKEN_FILE) {
  await writeFile(process.env.BROWSER_TOKEN_FILE, randomBytes(32).toString('hex'), {
    flag: 'wx',
    mode: 0o444,
  }).catch((error) => {
    if (error.code !== 'EEXIST') throw error
  })
}
await unlink(socket).catch((error) => {
  if (error.code !== 'ENOENT') throw error
})
process.umask(0o077)
const service = createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/account') {
    try {
      const result = await privatePage(await readBody(req, 128 * 1024))
      return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(result))
    } catch {
      return res.writeHead(502).end()
    }
  }
  if (req.method !== 'GET') return res.writeHead(405).end()
  if (req.url === '/health') return res.writeHead(204).end()
  try {
    const url = new URL(req.url, 'http://localhost')
    const type = url.pathname.slice(1)
    const id = url.searchParams.get('id') || ''
    if (!catalogPath(type, id)) return res.writeHead(400).end()
    const result = await localCatalog(type, id)
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(result))
  } catch (error) {
    console.warn('Catalog request failed', error.message.split('\n')[0])
    res.writeHead(502).end()
  }
})
service.listen(socket)
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    service.close()
    shutdown()
    service.closeAllConnections()
  })
