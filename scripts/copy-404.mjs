import { copyFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const indexHtml = resolve('dist', 'index.html')
const notFoundHtml = resolve('dist', '404.html')

if (!existsSync(indexHtml)) {
  console.error('dist/index.html missing — run vite build first')
  process.exit(1)
}

copyFileSync(indexHtml, notFoundHtml)
console.log('Copied dist/index.html → dist/404.html (SPA deep links on GitHub Pages)')
