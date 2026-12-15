const prefix = '/game-soundtracks/album/'
const root = document.querySelector('#pageContent')
const all = (node, selector) => Array.from(node.querySelectorAll(selector))
const text = (node) => node?.textContent?.replace(/\s+/g, ' ').trim()
function media(url) {
  if (!url) return ''
  const src = new URL(url, location.href)
  return src.protocol === 'https:' &&
    /(^|\.)vgmtreasurechest\.com$/.test(src.hostname) &&
    src.pathname.startsWith('/soundtracks/')
    ? src.href
    : ''
}
function albums(node) {
  const found = new Map()
  for (const a of all(node, 'a[href*="/game-soundtracks/album/"]')) {
    const id = a.pathname.slice(prefix.length).replace(/\/$/, '')
    if (
      a.origin !== location.origin ||
      !a.pathname.startsWith(prefix) ||
      !id ||
      id.includes('/') ||
      !text(a) ||
      found.has(id)
    )
      continue
    const row = a.closest('tr') || a
    found.set(id, {
      id,
      name: text(a),
      year: text(a).match(/\((\d{4})\)/)?.[1],
      cover: media(row.querySelector('img')?.src),
      catalog: row.querySelector('[albumid]')?.getAttribute('albumid'),
    })
  }
  return [...found.values()]
}
function respond({ action, id }) {
  if (
    document.title.includes('Just a moment') ||
    document.querySelector('#challenge-stage,#challenge-form') ||
    location.pathname.startsWith('/forums/')
  )
    return { verify: true }
  if (!root) return { error: true }
  if (document.documentElement.dataset.siteAccount !== 'member') return { verify: true }
  if (action === 'favorites' && location.pathname === '/cp/favorites') return albums(root)
  let button
  if (action === 'add' && location.pathname === prefix + id) {
    button = all(root, 'button,a,div,span')
      .reverse()
      .find(
        (el) =>
          el.getClientRects().length &&
          text(el).length < 60 &&
          text(el).toLowerCase().endsWith('add to favorites'),
      )
  }
  if (action === 'remove' && location.pathname === '/cp/favorites') {
    const row = all(root, 'tr').find((r) => all(r, 'a[href]').some((a) => a.pathname === prefix + id))
    const target = row?.querySelector(
      '[title="Remove album from this list"],[alt="Remove album from this list"],[aria-label="Remove album from this list"]',
    )
    button = target?.closest('button,input,a') || target
  }
  if (!button) return { error: true }
  // Let the member answer the site's own confirmation before reading the result.
  button.click()
  return { clicked: true }
}
chrome.runtime.onMessage.addListener((message, sender, send) => {
  if (sender.id === chrome.runtime.id) send(respond(message))
})
