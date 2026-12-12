import 'server-only'
import { and, asc, count, desc, eq, ilike, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm'
import { db } from '@/lib/db'
import { coreMaterial, item, itemDrawing, swgSize } from '@/lib/db/schema'
import { CORE_SLOT_COUNT, emptyCoreSlot, ITEM_TYPES, type ItemListRow, type ItemRecord, type ItemType, type ReferenceOptions } from './types'

export const PAGE_SIZE = 20

export type ItemListFilters = {
  q?: string
  type?: ItemType
  ctType?: string
  customer?: string
  drawing?: 'with' | 'without'
  page: number
}

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (c) => `\\${c}`)

const pick = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() || undefined

export function parseListFilters(params: Record<string, string | string[] | undefined>): ItemListFilters {
  const type = pick(params.type)
  const drawing = pick(params.drawing)
  const page = Number.parseInt(pick(params.page) ?? '1', 10)
  return {
    q: pick(params.q)?.slice(0, 60),
    type: ITEM_TYPES.includes(type as ItemType) ? (type as ItemType) : undefined,
    ctType: pick(params.ctType)?.slice(0, 60),
    customer: pick(params.customer)?.slice(0, 120),
    drawing: drawing === 'with' || drawing === 'without' ? drawing : undefined,
    page: Number.isFinite(page) && page > 0 ? Math.min(page, 10000) : 1,
  }
}

export async function listItems(filters: ItemListFilters): Promise<{ rows: ItemListRow[]; total: number }> {
  const conditions: SQL[] = []
  if (filters.q) {
    const term = `%${escapeLike(filters.q)}%`
    conditions.push(
      or(ilike(item.itemCode, term), ilike(item.customerPartCode, term), ilike(item.defaultCustomer, term)) as SQL,
    )
  }
  if (filters.type) conditions.push(eq(item.itemType, filters.type))
  if (filters.ctType) conditions.push(eq(item.ctType, filters.ctType))
  if (filters.customer) conditions.push(eq(item.defaultCustomer, filters.customer))
  if (filters.drawing === 'with') conditions.push(isNotNull(itemDrawing.itemId))
  if (filters.drawing === 'without') conditions.push(isNull(itemDrawing.itemId))
  const where = conditions.length ? and(...conditions) : undefined

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: item.id,
        itemCode: item.itemCode,
        itemType: item.itemType,
        ctType: item.ctType,
        customerPartCode: item.customerPartCode,
        defaultCustomer: item.defaultCustomer,
        primaryRatios: item.primaryRatios,
        secondaryRatios: item.secondaryRatios,
        drawingId: itemDrawing.itemId,
      })
      .from(item)
      .leftJoin(itemDrawing, eq(itemDrawing.itemId, item.id))
      .where(where)
      .orderBy(desc(item.updatedAt), desc(item.id))
      .limit(PAGE_SIZE)
      .offset((filters.page - 1) * PAGE_SIZE),
    db
      .select({ total: count() })
      .from(item)
      .leftJoin(itemDrawing, eq(itemDrawing.itemId, item.id))
      .where(where),
  ])

  return {
    rows: rows.map(({ drawingId, ...row }) => ({ ...row, hasDrawing: drawingId !== null })),
    total,
  }
}

export async function getFilterOptions(): Promise<{ ctTypes: string[]; customers: string[] }> {
  const [ctTypes, customers] = await Promise.all([
    db.selectDistinct({ value: item.ctType }).from(item).where(isNotNull(item.ctType)).orderBy(asc(item.ctType)),
    db
      .selectDistinct({ value: item.defaultCustomer })
      .from(item)
      .where(isNotNull(item.defaultCustomer))
      .orderBy(asc(item.defaultCustomer)),
  ])
  return {
    ctTypes: ctTypes.map((r) => r.value as string),
    customers: customers.map((r) => r.value as string),
  }
}

export async function getItem(id: number): Promise<ItemRecord | null> {
  const [row] = await db
    .select({
      item,
      drawingName: itemDrawing.fileName,
      drawingMime: itemDrawing.mimeType,
      drawingSize: itemDrawing.sizeBytes,
    })
    .from(item)
    .leftJoin(itemDrawing, eq(itemDrawing.itemId, item.id))
    .where(eq(item.id, id))
    .limit(1)
  if (!row) return null

  const { createdAt: _c, createdBy: _cb, updatedBy: _ub, updatedAt, ...rest } = row.item
  return {
    ...rest,
    cores: Array.from({ length: CORE_SLOT_COUNT }, (_, i) => ({ ...emptyCoreSlot(), ...rest.cores[i] })),
    updatedAt: updatedAt.toISOString(),
    drawing:
      row.drawingName && row.drawingMime && row.drawingSize !== null
        ? { fileName: row.drawingName, mimeType: row.drawingMime, sizeBytes: row.drawingSize }
        : null,
  }
}

export async function getReferenceOptions(): Promise<ReferenceOptions> {
  const [swg, materials] = await Promise.all([
    db.select().from(swgSize).orderBy(asc(swgSize.gauge)),
    db
      .select({ name: coreMaterial.name })
      .from(coreMaterial)
      .where(eq(coreMaterial.active, true))
      .orderBy(asc(coreMaterial.name)),
  ])
  return {
    swgGauges: swg.map((s) => ({ gauge: s.gauge, diameterMm: s.diameterMm })),
    coreMaterials: materials.map((m) => m.name),
  }
}

/** Returns a dimension only when every earlier item with the same customer part code agrees on it. */
export async function agreedDimensions(customerPartCode: string, excludeId?: number) {
  const rows = await db
    .select({ dimensions: item.dimensions })
    .from(item)
    .where(
      and(
        sql`lower(${item.customerPartCode}) = lower(${customerPartCode})`,
        excludeId ? sql`${item.id} <> ${excludeId}` : undefined,
      ),
    )
  if (!rows.length) return { status: 'none' as const }
  const values = new Set(rows.map((r) => r.dimensions?.trim() || ''))
  if (values.size === 1 && !values.has('')) {
    return { status: 'agreed' as const, dimensions: [...values][0], count: rows.length }
  }
  return { status: 'conflict' as const, count: rows.length }
}
