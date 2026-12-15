import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
const files = readdirSync('dist', { recursive: true }).filter(
  (p) => p.includes('.') && !p.endsWith('.zip') && p !== 'sw.js',
)
const source = readFileSync('worker.js', 'utf8')
const hash = createHash('sha256').update(source)
for (const name of files) hash.update(name).update(readFileSync('dist/' + name))
const urls = files.map((p) => (p === 'index.html' ? '/' : '/' + p))
writeFileSync(
  'dist/sw.js',
  `const version="khplay-${hash.digest('hex').slice(0, 12)}", files=${JSON.stringify(urls)};\n` + source,
)
execFileSync('zip', [
  '-q',
  '-j',
  'dist/khplay-chrome.zip',
  ...readdirSync('extension').map((f) => 'extension/' + f),
])
