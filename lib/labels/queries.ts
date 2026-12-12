import 'server-only'
import { desc, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { item, labelTemplate, technicalInstruction, workOrder } from '@/lib/db/schema'
import { getTi } from '@/lib/ti/queries'
import type { TiRow } from '@/lib/ti/types'
import { defaultElements } from './defaults'
import { rowCountFor } from './rows'
import type { LabelSource, LabelTemplate } from './types'

export async function listLabelItems(): Promise<{ itemCode: string; ctType: string | null }[]> {
  return db
    .select({ itemCode: item.itemCode, ctType: item.ctType })
    .from(item)
    .where(eq(item.itemType, 'CT'))
    .orderBy(item.itemCode)
}

const ratioText = (primary: number[], secondary: number[]) =>
  primary.length ? `${primary.join('-')}/${secondary[0] ?? ''}${secondary.length ? 'A' : ''}` : ''

export function sourceFromTi(ti: TiRow): LabelSource {
  const { order, electrical, spec, cores } = ti.data
  const serial = order.serialLabel.split(/\s+(?:to|–|-)\s+/i)[0]?.trim() || ti.tiNumber
  return {
    itemNo: order.customerPartCode || order.itemCode,
    ratioText: ratioText(electrical.primaryRatios, electrical.secondaryRatios),
    cores,
    bil: spec.bil,
    stc: spec.stc,
    frequency: spec.frequencyHz ? `${spec.frequencyHz}Hz` : '',
    insulationClass: spec.insulationClass,
    referenceStandard: spec.referenceStandard,
    firstSerial: serial,
    year: ti.tiDate.slice(-4),
    origin: 'ti',
    tiNumber: ti.tiNumber,
  }
}

/** Latest TI for the item code, preferring a checked one; falls back to the Item master. */
export async function getLabelSource(itemCode: string, tiId?: number): Promise<LabelSource | null> {
  if (tiId) {
    const ti = await getTi(tiId)
    if (ti && ti.data.order.itemCode === itemCode) return sourceFromTi(ti)
  }
  const [latest] = await db
    .select({ id: technicalInstruction.id })
    .from(technicalInstruction)
    .innerJoin(workOrder, eq(workOrder.id, technicalInstruction.workOrderId))
    .innerJoin(item, eq(item.id, workOrder.itemId))
    .where(eq(item.itemCode, itemCode))
    .orderBy(sql`(${technicalInstruction.status} = 'checked') desc`, desc(technicalInstruction.id))
    .limit(1)
  if (latest) {
    const ti = await getTi(latest.id)
    if (ti) return sourceFromTi(ti)
  }

  const [row] = await db.select().from(item).where(eq(item.itemCode, itemCode)).limit(1)
  if (!row) return null
  return {
    itemNo: row.customerPartCode || row.itemCode,
    ratioText: ratioText(row.primaryRatios, row.secondaryRatios),
    cores: row.cores,
    bil: row.bil ?? '',
    stc: row.stc ?? '',
    frequency: row.frequencyHz ? `${row.frequencyHz}Hz` : '',
    insulationClass: row.insulationClass ?? '',
    referenceStandard: row.referenceStandard ?? '',
    firstSerial: '2611TPC00001',
    year: String(new Date().getFullYear()),
    origin: 'item',
    tiNumber: null,
  }
}

export const DEFAULT_SIZE = { widthMm: 100, heightMm: 35 }

export async function getLabelTemplate(itemCode: string, rowCount: number): Promise<LabelTemplate> {
  const [row] = await db
    .select()
    .from(labelTemplate)
    .where(sql`${labelTemplate.itemCode} = ${itemCode} and ${labelTemplate.rowCount} = ${rowCount}`)
    .limit(1)
  if (row) {
    return {
      id: row.id,
      itemCode,
      rowCount,
      widthMm: Number(row.widthMm),
      heightMm: Number(row.heightMm),
      requiresLabel: row.requiresLabel,
      requiresBarcode: row.requiresBarcode,
      barcodeSymbology: 'code128',
      barcodeValue: row.barcodeValue,
      printerName: row.printerName,
      elements: row.elements,
      isDefault: false,
      updatedAt: row.updatedAt.toISOString(),
    }
  }
  return {
    id: null,
    itemCode,
    rowCount,
    ...DEFAULT_SIZE,
    requiresLabel: true,
    requiresBarcode: false,
    barcodeSymbology: 'code128',
    barcodeValue: '{{serial}}',
    printerName: null,
    elements: defaultElements(rowCount, DEFAULT_SIZE.widthMm, DEFAULT_SIZE.heightMm),
    isDefault: true,
    updatedAt: null,
  }
}

export { rowCountFor }
