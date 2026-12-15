import { fork } from 'node:child_process'
import { once } from 'node:events'

function queue(script, timeout, idleMs, limit) {
  let worker,
    idle,
    stopping = false
  let tail = Promise.resolve()
  const pending = new Map()

  // Keep Playwright and the HTML documents out of the long-lived audio server.
  function closeWorker() {
    clearTimeout(idle)
    if (worker?.connected) worker.disconnect()
    worker = undefined
  }
  function shutdown() {
    stopping = true
    closeWorker()
  }

  async function run(type, id, deadline) {
    if (stopping || Date.now() >= deadline) throw Error('Worker busy')
    clearTimeout(idle)
    if (!worker?.connected)
      worker = fork(new URL(script, import.meta.url), [], { execArgv: [], serialization: 'advanced' })
    const child = worker
    const controller = new AbortController()
    const cancel = () => controller.abort()
    const timer = setTimeout(cancel, deadline - Date.now())
    child.once('exit', cancel)
    try {
      const response = once(child, 'message', { signal: controller.signal })
      child.send({ type, id, deadline })
      const [{ data, error }] = await response
      if (error) throw Error(error)
      return data
    } finally {
      child.off('exit', cancel)
      clearTimeout(timer)
      if (controller.signal.aborted) closeWorker()
      else if (!stopping) idle = setTimeout(closeWorker, idleMs).unref()
    }
  }

  // One page at a time. Identical concurrent requests share the same result.
  function request(type, id = '') {
    const key = type + '/' + id
    if (pending.has(key)) return pending.get(key)
    if (stopping || pending.size >= limit) return Promise.reject(Error('Worker busy'))
    const deadline = Date.now() + timeout
    const job = tail.then(() => run(type, id, deadline)).finally(() => pending.delete(key))
    tail = job.catch(() => {})
    pending.set(key, job)
    return job
  }

  return { request, shutdown }
}
const pages = queue('./browser.js', 15000, 12000, 12)
const images = queue('./artwork.js', 30000, 4000, 24)
export const catalog = pages.request
export const artwork = (src) => images.request('cover', src)
export function shutdown() {
  pages.shutdown()
  images.shutdown()
}
