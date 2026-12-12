// Local print agent: run on the PC that is connected to the label printer.
//   cd print-agent && npm install && node agent.mjs
// Set ALLOWED_ORIGIN to your app's address, for example https://ct-ti.example.com
import http from 'node:http'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { getPrinters, print } from 'pdf-to-printer'

const PORT = Number(process.env.PORT ?? 9100)
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN ?? '*'

const send = (res, status, body) => {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Private-Network': 'true',
  })
  res.end(JSON.stringify(body))
}

const readBody = (req) =>
  new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > 25 * 1024 * 1024) {
        reject(new Error('Job too large'))
        req.destroy()
      } else chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })

http
  .createServer(async (req, res) => {
    if (req.method === 'OPTIONS') return send(res, 204, {})
    try {
      if (req.method === 'GET' && req.url === '/printers') {
        const printers = await getPrinters()
        return send(res, 200, { printers: printers.map((p) => p.name) })
      }
      if (req.method === 'POST' && req.url === '/print') {
        const { printer, pdfBase64 } = JSON.parse(await readBody(req))
        const known = (await getPrinters()).map((p) => p.name)
        if (!known.includes(printer)) return send(res, 400, { ok: false, error: `Printer "${printer}" is not installed on this computer.` })
        const dir = await mkdtemp(join(tmpdir(), 'label-'))
        const file = join(dir, 'label.pdf')
        try {
          await writeFile(file, Buffer.from(pdfBase64, 'base64'))
          await print(file, { printer, scale: 'noscale' })
        } finally {
          await rm(dir, { recursive: true, force: true })
        }
        return send(res, 200, { ok: true })
      }
      send(res, 404, { ok: false, error: 'Not found' })
    } catch (error) {
      send(res, 500, { ok: false, error: error instanceof Error ? error.message : 'Print failed' })
    }
  })
  .listen(PORT, '127.0.0.1', () => console.log(`Label print agent listening on http://127.0.0.1:${PORT}`))
