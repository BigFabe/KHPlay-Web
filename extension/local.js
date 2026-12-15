if (location.port === '4173') {
  window.addEventListener('message', async (event) => {
    if (event.source !== window || event.origin !== location.origin || !event.data?.kh) return
    const { kh, id, request } = event.data
    if (kh === 'ping') {
      window.postMessage({ khReady: true }, location.origin)
      return
    }
    if (!request) return
    try {
      const answer = await chrome.runtime.sendMessage({ kh, id })
      window.postMessage({ ...answer, khAnswer: request }, location.origin)
    } catch {
      window.postMessage({ khAnswer: request, error: 'unavailable' }, location.origin)
    }
  })
  window.postMessage({ khReady: true }, location.origin)
}
