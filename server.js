import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { pathToFileURL } from 'node:url'

const types = { '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }

export function serve(port) {
  return createServer(async (req, res) => {
    if (req.headers['user-agent']?.includes('Claude-Agent')) {
      res.writeHead(403, { 'Cache-Control': 'private, no-store' }).end()
      return
    }
    const path = new URL(req.url, 'http://localhost').pathname
    const file = path === '/' ? '/index.html' : path
    try {
      if (!/^\/[\w.-]+$/.test(file) || !types[extname(file)]) throw Error()
      const bytes = await readFile(new URL('./public' + file, import.meta.url))
      res.writeHead(200, { 'Content-Type': types[extname(file)], 'Cache-Control': 'no-cache' })
      res.end(bytes)
    } catch {
      res.writeHead(404).end()
    }
  }).listen(port, '127.0.0.1')
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  serve(Number(process.env.PORT || 4173)).on('listening', () => console.log('http://localhost:' + (process.env.PORT || 4173)))
}
