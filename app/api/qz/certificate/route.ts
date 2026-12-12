import { getLabelUser } from '@/lib/labels/access'

export const dynamic = 'force-dynamic'

/** Public certificate QZ Tray uses to trust this site. Empty when signing is not set up yet. */
export async function GET() {
  if (!(await getLabelUser())) return new Response('Unauthorized', { status: 401 })
  const certificate = process.env.QZ_CERTIFICATE?.replace(/\\n/g, '\n') ?? ''
  return new Response(certificate, { headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } })
}
