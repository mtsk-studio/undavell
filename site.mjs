// Copy only the files served at the Pages origin. Never upload the repository.
import { createServer } from 'node:http'
import { agentFiles } from './catalog.mjs'
import { mkdir, copyFile, readFile, readdir, writeFile } from 'node:fs/promises'

const pages = new URL('./site/', import.meta.url)
const files = {
  'index.html': 'dist/index.html',
  'preview.html': 'studio/preview.html',
  'preview.css': 'studio/preview.css',
  'preview.js': 'studio/preview.js',
  'preview-spec.js': 'studio/preview-spec.js',
  'mercury.webp': 'studio/mercury.webp',
  'AI.md': 'AI.md',
  'recordings.js': 'dist/recordings.js',
  'map-worker.js': 'dist/map-worker.js',
  'undavell.js': 'dist/undavell.js',
  'undavell-water.js': 'dist/undavell-water.js',
  'undavell-bake.js': 'dist/undavell-bake.js',
  'undavell.schema.json': 'dist/undavell.schema.json',
  'index.d.ts': 'src/index.d.ts',
  'bake.d.ts': 'src/bake.d.ts',
  'llms.txt': 'llms.txt',
  'credits.txt': 'credits.txt',
  'LICENSE.txt': 'LICENSE'
}
await mkdir(new URL('previews/', pages), { recursive: true })
for (const name of await readdir(new URL('studio/previews/', import.meta.url))) {
  if (name.endsWith('.webp')) files['previews/' + name] = 'studio/previews/' + name
}
for (const [name, file] of Object.entries(files)) {
  await copyFile(new URL(file, import.meta.url), new URL(name, pages))
}
const published=new Set(Object.keys(files))
for (const [name, data] of Object.entries(agentFiles(Object.keys(files)))) {
  const target=new URL(name,pages)
  await mkdir(new URL('.',target),{recursive:true})
  await writeFile(target,JSON.stringify(data)+'\n')
  published.add(name)
}
console.log('Prepared site/')

if (process.argv.includes('--serve')) {
  const port = Number(process.env.PORT || 4178)
  const contentTypes = { css: 'text/css', md: 'text/markdown', html: 'text/html', js: 'text/javascript', json: 'application/json', webp: 'image/webp' }
  const server = createServer(async (req, res) => {
    const path = req.url.split('?')[0].slice(1) || 'index.html'
    if (!published.has(path)) return res.writeHead(404).end()
    try {
      const body = await readFile(new URL(path, pages))
      const type = contentTypes[path.split('.').at(-1)] || 'text/plain'
      res.writeHead(200, {
        'Content-Type': type === 'image/webp' ? type : type + '; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store'
      })
      res.end(body)
    } catch {
      res.writeHead(500).end()
    }
  })
  server.listen(port, '127.0.0.1', () => console.log('Water Studio  http://127.0.0.1:' + port + '/'))
}
