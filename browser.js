import { base, prefix, lists } from './src/library.js'

import { chromium } from 'playwright-core'
import { parseCatalog, parseStreams } from './catalog.js'

let browser
process.once('disconnect', async () => {
  await browser?.close()
})

function allowed(url) {
  const { origin, pathname } = new URL(url)
  return (
    origin === base &&
    (pathname.startsWith(prefix) || pathname === '/search' || Object.values(lists).includes(pathname))
  )
}

async function read(path, deadline) {
  if (Date.now() >= deadline) throw Error('Catalog busy')
  let page
  try {
    if (!browser?.isConnected()) {
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
        chromiumSandbox: true,
        headless: false,
        args: ['--ozone-platform=headless'],
        timeout: 6000,
        handleSIGINT: false,
        handleSIGTERM: false,
      })
      if (!process.connected) {
        await browser.close()
        throw Error('Shutting down')
      }
    }
    // A fresh context per document keeps cookies and page state out of other requests.
    page = await browser.newPage({ javaScriptEnabled: false, serviceWorkers: 'block' })
    await page.route('**/*', (route) => {
      const req = route.request()
      return req.resourceType() === 'document' && req.frame() === page.mainFrame() && allowed(req.url())
        ? route.continue()
        : route.abort()
    })
    const response = await page.goto(base + path, {
      waitUntil: 'domcontentloaded',
      timeout: Math.max(1, Math.min(10000, deadline - Date.now())),
    })
    if (!response?.ok() || !allowed(response.url())) throw Error('KHInsider HTTP ' + response?.status())
    return { html: await response.text(), pathname: new URL(response.url()).pathname }
  } finally {
    await page?.close().catch(() => {})
  }
}

async function lookup(type, id, deadline) {
  const path =
    type === 'search'
      ? '/search?search=' + encodeURIComponent(id)
      : type === 'album' || type === 'song'
        ? prefix + id
        : lists[type]
  if (!allowed(base + path)) throw Error('Invalid catalog path')
  const page = await read(path, deadline)
  if (type !== 'song') return parseCatalog(type, page)
  const links = parseStreams(page.html)
  if (!links.flac && !links.mp3) throw Error('No stream')
  return links
}

process.on('message', async ({ type, id, deadline }) => {
  try {
    const data = await lookup(type, id, deadline)
    if (process.connected) process.send({ data })
  } catch (error) {
    if (process.connected) process.send({ error: error.message.split('\n')[0] })
  }
})
