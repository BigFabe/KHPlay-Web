import { base, prefix } from './src/library.js'
import { parsePage, validPart } from './catalog.js'

const favorites = '/cp/favorites'
const scripts = new Set([
  'https://ajax.googleapis.com/ajax/libs/jquery/3.1.0/jquery.min.js',
  'https://cdn.jsdelivr.net/jquery.cookie/1.4.1/jquery.cookie.min.js',
  'https://ajax.googleapis.com/ajax/libs/jqueryui/1.13.2/jquery-ui.min.js',
])

async function restrictedPage(browser, cookies, interactive) {
  const page = await browser.newPage({
    javaScriptEnabled: interactive,
    acceptDownloads: false,
    serviceWorkers: 'block',
  })
  try {
    page.setDefaultTimeout(7500)
    await page.context().addCookies(cookies)
    await page.context().route('**/*', (route) => {
      const req = route.request()
      const url = new URL(req.url())
      if (
        !interactive &&
        req.method() !== 'GET' &&
        (req.method() !== 'POST' || url.href !== base + '/forums/index.php?login/login')
      )
        return route.abort()
      if (
        url.origin === base &&
        ['document', 'script', 'fetch', 'xhr', 'stylesheet'].includes(req.resourceType())
      )
        return route.continue()
      if (
        interactive &&
        req.resourceType() === 'script' &&
        req.method() === 'GET' &&
        scripts.has(url.href)
      )
        return route.continue()
      return route.abort()
    })
    await page.context().routeWebSocket('**/*', (socket) => socket.close())
    return page
  } catch {
    await page.close()
    throw Error()
  }
}

async function signIn(browser, { username, password }) {
  const page = await restrictedPage(browser, [], false)
  try {
    const response = await page.goto(base + '/forums/login', { waitUntil: 'domcontentloaded' })
    if (!response.ok() || new URL(page.url()).origin !== base) return { verification: true }
    const form = page.locator('form').filter({ has: page.locator('input[name=password]') })
    if (
      (await form.count()) !== 1 ||
      !(await form.evaluate(
        (f) =>
          f.method === 'post' &&
          f.action === 'https://downloads.khinsider.com/forums/index.php?login/login',
      ))
    )
      return { verification: true }
    await form.locator('[name=login]').fill(username)
    await form.locator('[name=password]').fill(password)
    await form.locator('[name=remember]').evaluate((input) => {
      input.checked = false
    })
    await Promise.all([
      page.waitForEvent('framenavigated', (frame) => frame === page.mainFrame()),
      form.locator('[type=submit]').click(),
    ])
    await page.waitForLoadState('domcontentloaded')
    if (
      /two-step|captcha|challenge/i.test(page.url()) ||
      (await page.locator('#challenge-form,input[name=code]').count())
    )
      return { verification: true }
    return { cookies: await page.context().cookies(base) }
  } finally {
    await page.close()
  }
}

async function open(page, path) {
  const response = await page.goto(base + path, { waitUntil: 'domcontentloaded' })
  if (!response.ok() || page.url() !== base + path || (await page.locator('#pageContent').count()) !== 1)
    throw Error()
  await page.waitForSelector('html[data-site-account]', { state: 'attached' })
  return (await page.locator('html').getAttribute('data-site-account')) === 'member'
}

export async function accountPage(browser, input) {
  const { action, id } = input
  const login = action === 'login'
  if (!['favorites', 'login', 'add', 'remove'].includes(action)) throw Error()
  if (
    (action === 'add' || action === 'remove') &&
    (typeof id !== 'string' || !validPart(id) || new URL(base + prefix + id).pathname !== prefix + id)
  )
    throw Error()
  const session = login ? await signIn(browser, input) : input
  if (session.verification) return session
  const page = await restrictedPage(browser, session.cookies, true)
  try {
    if (!(await open(page, favorites))) return { expired: true }
    const read = async () => {
      const root = page.locator('#pageContent')
      const albums = parsePage(await root.evaluate((node) => node.outerHTML))
      const catalog = await root
        .locator('tr')
        .evaluateAll((rows) =>
          Object.fromEntries(
            rows.map((row) => [
              row.querySelector('a[href*="/game-soundtracks/album/"]')?.pathname,
              row.getAttribute('albumid') || row.querySelector('[albumid]')?.getAttribute('albumid'),
            ]),
          ),
        )
      for (const album of albums) {
        album.catalog ||= catalog[prefix + album.id]
        album.year ||= album.name.match(/\((\d{4})\)/)?.[1]
      }
      return albums
    }
    let items = await read()
    const add = action === 'add'
    if ((add || action === 'remove') && items.some((a) => a.id === id) !== add) {
      const root = page.locator('#pageContent')
      if (add) {
        if (!(await open(page, prefix + id))) return { expired: true }
        await root
          .getByText(/add to favorites$/i)
          .last()
          .click()
      } else {
        const row = await root
          .locator('tr')
          .evaluateAll(
            (rows, path) =>
              rows.findIndex((r) =>
                Array.from(r.querySelectorAll('a[href]')).some(
                  (a) => a.origin === location.origin && a.pathname.replace(/\/$/, '') === path,
                ),
              ),
            prefix + id,
          )
        if (row < 0) throw Error()
        page.once('dialog', (d) =>
          d.type() === 'confirm' && /favor|remove/i.test(d.message()) ? d.accept() : d.dismiss(),
        )
        await root
          .locator('tr')
          .nth(row)
          .locator(
            '[title="Remove album from this list"],[alt="Remove album from this list"],[aria-label="Remove album from this list"]',
          )
          .first()
          .click()
      }
      // Never repeat a mutation on a slow response. Verify against a fresh listing.
      await page.waitForTimeout(1800)
      if (!(await open(page, favorites))) return { expired: true }
      items = await read()
      if (items.some((a) => a.id === id) !== add) throw Error()
    }
    return { items, cookies: await page.context().cookies(base) }
  } finally {
    await page.close()
  }
}
