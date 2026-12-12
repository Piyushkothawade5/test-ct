import { createSign } from 'node:crypto'
import { getLabelUser } from '@/lib/labels/access'

export const dynamic = 'force-dynamic'

/** Signs a QZ Tray request with the site's private key so prints run without a prompt. */
export async function POST(request: Request) {
  if (!(await getLabelUser())) return new Response('Unauthorized', { status: 401 })
  const key = process.env.QZ_PRIVATE_KEY?.replace(/\\n/g, '\n')
  if (!key) return new Response('', { headers: { 'Content-Type': 'text/plain' } })

  const toSign = await request.text()
  if (!toSign || toSign.length > 10_000) return new Response('Bad request', { status: 400 })
  try {
    const signer = createSign('SHA512')
    signer.update(toSign)
    return new Response(signer.sign(key, 'base64'), { headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } })
  } catch {
    return new Response('Signing failed', { status: 500 })
  }
}
