import { readFile } from 'node:fs/promises'
import { accountPage } from './member.js'
import { chromium } from 'playwright-core'
import { base } from './src/library.js'
import { allowedRedirect, catalogPath, parseCatalog, parseStreams } from './catalog.js'

export async function connectBrowser() {
  const token = await readFile(process.env.BROWSER_TOKEN_FILE, 'utf8')
  if (!/^[a-f0-9]{64}$/.test(token)) throw Error('Invalid browser token')
  const launch = encodeURIComponent(JSON.stringify({ headless: false }))
  const remote = await chromium.connectOverCDP('ws://127.0.0.1:3000/chromium?launch=' + launch, {
    headers: { Authorization: 'Bearer ' + token },
    timeout: 6000,
  })
  try {
    const page = await remote.newPage()
    await page.goto('chrome://sandbox', { timeout: 3000 })
    const status = await page.locator('body').innerText({ timeout: 2000 })
    await page.close()
    if (
      !/PID namespaces\s+Yes/.test(status) ||
      !/Network namespaces\s+Yes/.test(status) ||
      !/Seccomp-BPF sandbox\s+Yes/.test(status)
    )
      throw Error('Chromium sandbox unavailable')
    return remote
  } catch (error) {
    await remote.close()
    throw error
  }
}

function launch() {
  if (process.env.BROWSER_TOKEN_FILE) return connectBrowser()
  return chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    chromiumSandbox: true,
    headless: false,
    args: ['--ozone-platform=headless'],
    timeout: 6000,
    handleSIGINT: false,
    handleSIGTERM: false,
  })
}

let browser
process.once('disconnect', async () => {
  await browser?.close()
})

// Read only the main HTTP response. Never hand remote HTML to the renderer.
async function read(page, path, deadline) {
  const session = await page.context().newCDPSession(page)
  const first = new URL(base + path).href
  await session.send('Fetch.enable', {
    patterns: [
      { urlPattern: '*', requestStage: 'Request' },
      { urlPattern: '*', requestStage: 'Response' },
    ],
  })
  const { promise, resolve, reject } = Promise.withResolvers()
  let hops = 0
  async function paused({
    requestId,
    request,
    resourceType,
    responseStatusCode,
    responseErrorReason,
    responseHeaders,
  }) {
    if (resourceType !== 'Document' || request.method !== 'GET' || responseErrorReason)
      throw Error('Unexpected request')
    if (!responseStatusCode) {
      if (++hops > 4 || (hops === 1 ? request.url !== first : !allowedRedirect(request.url)))
        throw Error('Unexpected redirect')
      return session.send('Fetch.continueRequest', { requestId })
    }
    if ([301, 302, 303, 307, 308].includes(responseStatusCode))
      return session.send('Fetch.continueRequest', { requestId })
    if (
      responseStatusCode !== 200 ||
      !responseHeaders.some(
        (h) => h.name.toLowerCase() === 'content-type' && /^text\/html\b/i.test(h.value),
      )
    )
      throw Error('Catalog HTTP ' + responseStatusCode)
    const { stream: handle } = await session.send('Fetch.takeResponseBodyAsStream', { requestId })
    let size = 0
    const chunks = []
    for (;;) {
      const { data, base64Encoded, eof } = await session.send('IO.read', { handle, size: 65536 })
      const chunk = Buffer.from(data, base64Encoded ? 'base64' : 'utf8')
      size += chunk.length
      if (size > 12 * 1024 * 1024) throw Error('Catalog document too large')
      chunks.push(chunk)
      if (eof) break
    }
    resolve({ html: Buffer.concat(chunks).toString(), pathname: new URL(request.url).pathname })
  }
  session.on('Fetch.requestPaused', (e) => paused(e).catch(reject))
  // Closing this single-use page cancels the paused navigation, including on timeout.
  const timeout = Math.max(1, deadline - Date.now())
  const timer = setTimeout(() => reject(Error('Catalog timeout')), timeout)
  page.goto(first, { timeout }).then(() => reject(Error('Unexpected navigation')), reject)
  try {
    return await promise
  } finally {
    clearTimeout(timer)
  }
}
async function lookup(type, id, deadline) {
  const path = type === 'account' || catalogPath(type, id)
  if (!path || Date.now() >= deadline) throw Error('Invalid catalog request')
  if (!browser?.isConnected()) {
    browser = await launch()
    if (!process.connected) {
      await browser.close()
      throw Error('Shutting down')
    }
  }
  if (type === 'account') return accountPage(browser, id)
  const page = await browser.newPage({ javaScriptEnabled: false, serviceWorkers: 'block' })
  try {
    const document = await read(page, path, deadline)
    if (type !== 'song') return parseCatalog(type, document)
    const links = parseStreams(document.html)
    if (!links.flac && !links.mp3) throw Error('No stream')
    return links
  } finally {
    await page.close().catch(() => {})
  }
}
process.on('message', async ({ type, id, deadline }) => {
  try {
    const data = await lookup(type, id, deadline)
    if (process.connected) process.send({ data })
  } catch (error) {
    if (process.connected)
      process.send({ error: type === 'account' ? 'Account unavailable' : error.message.split('\n')[0] })
  }
})
