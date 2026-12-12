import { revalidatePath } from 'next/cache'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { item, itemDrawing } from '@/lib/db/schema'
import { getItemActor } from '@/lib/items/access'

const MAX_BYTES = 4 * 1024 * 1024

const SIGNATURES: Record<string, (b: Buffer) => boolean> = {
  'application/pdf': (b) => b.subarray(0, 5).toString('latin1') === '%PDF-',
  'image/png': (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/webp': (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
}

const json = (status: number, error: string) => Response.json({ error }, { status })

function parseId(raw: string) {
  const id = Number(raw)
  return Number.isInteger(id) && id > 0 ? id : null
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getItemActor('view')
  if (!actor) return json(403, 'Forbidden')
  const id = parseId((await params).id)
  if (!id) return json(400, 'Invalid item')

  const [drawing] = await db.select().from(itemDrawing).where(eq(itemDrawing.itemId, id)).limit(1)
  if (!drawing || !SIGNATURES[drawing.mimeType]) return json(404, 'No drawing')

  const safeName = drawing.fileName.replace(/[^\w.\- ]/g, '_')
  return new Response(new Uint8Array(drawing.data), {
    headers: {
      'Content-Type': drawing.mimeType,
      'Content-Length': String(drawing.sizeBytes),
      'Content-Disposition': `inline; filename="${safeName}"`,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
      'Cache-Control': 'private, no-store',
    },
  })
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getItemActor('edit')
  if (!actor) return json(403, 'Forbidden')
  const id = parseId((await params).id)
  if (!id) return json(400, 'Invalid item')

  const [exists] = await db.select({ id: item.id }).from(item).where(eq(item.id, id)).limit(1)
  if (!exists) return json(404, 'Item not found')

  const form = await req.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File)) return json(400, 'No file uploaded')
  if (file.size === 0 || file.size > MAX_BYTES) return json(400, 'Drawing must be under 4 MB')

  const check = SIGNATURES[file.type]
  const data = Buffer.from(await file.arrayBuffer())
  if (!check || !check(data)) return json(400, 'Only PDF, PNG, JPEG or WebP drawings are allowed')

  const values = {
    itemId: id,
    fileName: file.name.slice(0, 200) || 'drawing',
    mimeType: file.type,
    sizeBytes: data.length,
    data,
    uploadedBy: actor.userId,
    uploadedAt: new Date(),
  }
  await db.insert(itemDrawing).values(values).onConflictDoUpdate({ target: itemDrawing.itemId, set: values })
  revalidatePath('/items')
  revalidatePath(`/items/${id}`)
  return Response.json({ ok: true })
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getItemActor('edit')
  if (!actor) return json(403, 'Forbidden')
  const id = parseId((await params).id)
  if (!id) return json(400, 'Invalid item')

  await db.delete(itemDrawing).where(eq(itemDrawing.itemId, id))
  revalidatePath('/items')
  revalidatePath(`/items/${id}`)
  return Response.json({ ok: true })
}
