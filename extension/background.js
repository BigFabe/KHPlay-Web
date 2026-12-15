const host = 'https://downloads.khinsider.com'
const prefix = '/game-soundtracks/album/'
const favorites = '/cp/favorites'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
async function run({ kh, id }) {
  if (kh === 'login') {
    await chrome.tabs.create({ url: host + '/forums/login' })
    return true
  }
  if (!['favorites', 'add', 'remove'].includes(kh)) throw Error()
  if (
    kh !== 'favorites' &&
    (!id || /[/?#\\]/.test(id) || new URL(prefix + id, host).pathname !== prefix + id)
  )
    throw Error()
  const path = kh === 'add' ? prefix + id : favorites
  // Only operate on a tab created for this request, never on a user's existing tab.
  const tab = await chrome.tabs.create({ url: host + path, active: kh === 'remove' })
  let keep = false
  async function read(action) {
    for (let i = 0; i < 55; i++) {
      await wait(350)
      const current = await chrome.tabs.get(tab.id)
      if (current.status !== 'complete') continue
      const result = await chrome.tabs.sendMessage(tab.id, { action, id }).catch(() => null)
      if (!result) continue
      if (result.verify) {
        keep = true
        await chrome.tabs.update(tab.id, { active: true })
        throw Error('Confirm access')
      }
      if (result.error) throw Error('Unavailable')
      return result
    }
    throw Error('Timeout')
  }
  try {
    const result = await read(kh)
    if (kh === 'favorites') return result
    await wait(1800)
    await chrome.tabs.update(tab.id, { url: host + favorites })
    return await read('favorites')
  } finally {
    if (!keep) await chrome.tabs.remove(tab.id).catch(() => {})
  }
}
chrome.runtime.onMessage.addListener((message, sender, send) => {
  if (
    !['http://localhost:4173', 'http://127.0.0.1:4173'].includes(sender.origin) ||
    sender.frameId !== 0
  )
    return false
  run(message).then(
    (result) => send({ result }),
    () => send({ error: 'KHInsider' }),
  )
  return true
})
