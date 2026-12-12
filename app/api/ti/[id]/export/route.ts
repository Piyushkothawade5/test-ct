import { getTiActor } from '@/lib/ti/access'
import { buildTiSheet } from '@/lib/ti/export-model'
import { buildTiPdf } from '@/lib/ti/export-pdf'
import { buildTiWorkbook } from '@/lib/ti/export-xlsx'
import { getTi } from '@/lib/ti/queries'

const json = (status: number, error: string) => Response.json({ error }, { status })

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getTiActor()
  if (!actor?.canView) return json(403, 'Forbidden')

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return json(400, 'Invalid TI')
  const format = new URL(req.url).searchParams.get('format')
  if (format !== 'xlsx' && format !== 'pdf') return json(400, 'Format must be xlsx or pdf')

  const ti = await getTi(id)
  if (!ti) return json(404, 'TI not found')
  const sheet = buildTiSheet(ti)

  const headers = {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  }
  if (format === 'xlsx') {
    const body = await buildTiWorkbook(sheet)
    return new Response(new Uint8Array(body), {
      headers: {
        ...headers,
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${sheet.fileName}.xlsx"`,
      },
    })
  }
  const body = await buildTiPdf(sheet)
  return new Response(new Uint8Array(body), {
    headers: {
      ...headers,
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${sheet.fileName}.pdf"`,
    },
  })
}
