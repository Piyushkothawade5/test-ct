import 'server-only'
import { and, asc, desc, eq, gt, ilike, lt, or, sql, type SQL } from 'drizzle-orm'
import { db } from '@/lib/db'
import { item, technicalInstruction, workOrder } from '@/lib/db/schema'
import { buildSpecification, serialLabel as formatSerial } from './derive'
import { loadSettings, type WorkOrderSettings } from './settings'
import type { WorkOrderRow } from './types'

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (c) => `\\${c}`)

const columns = {
  wo: workOrder,
  item,
}

type Joined = { wo: typeof workOrder.$inferSelect; item: typeof item.$inferSelect }

export function toRow(row: Joined, settings: WorkOrderSettings): WorkOrderRow {
  const { wo, item: it } = row
  const hasSerial = wo.serialPrefix != null && wo.serialStart != null && wo.serialEnd != null
  return {
    id: wo.id,
    tiNumber: wo.tiNumber,
    tiChecked: wo.tiChecked,
    itemId: wo.itemId,
    itemCode: it.itemCode,
    ctType: it.ctType,
    woNumber: wo.woNumber,
    customer: wo.customer,
    poNumber: wo.poNumber,
    poDate: wo.poDate,
    poItemNumber: wo.poItemNumber,
    quantity: wo.quantity,
    customerPartCode: it.customerPartCode,
    specification: buildSpecification(it, settings.specification),
    specificationNote: wo.specificationNote,
    serialPrefix: wo.serialPrefix,
    serialStart: wo.serialStart,
    serialEnd: wo.serialEnd,
    serialLabel: hasSerial ? formatSerial(settings.serial, wo.serialPrefix!, wo.serialStart!, wo.serialEnd!) : null,
    serialManual: wo.serialManual,
    updatedAt: wo.updatedAt.toISOString(),
  }
}

const base = () => db.select(columns).from(workOrder).innerJoin(item, eq(item.id, workOrder.itemId))

const tiOrder = [asc(workOrder.tiYear), asc(workOrder.tiSeq)]

export async function listWorkOrders(): Promise<WorkOrderRow[]> {
  const settings = await loadSettings()
  const [rows, tis] = await Promise.all([
    base().orderBy(...tiOrder),
    db.select({ id: technicalInstruction.id, workOrderId: technicalInstruction.workOrderId }).from(technicalInstruction),
  ])
  const tiByWorkOrder = new Map(tis.map((t) => [t.workOrderId, t.id]))
  return rows.map((r) => ({ ...toRow(r, settings), tiId: tiByWorkOrder.get(r.wo.id) ?? null }))
}

export async function getWorkOrder(id: number): Promise<WorkOrderRow | null> {
  const settings = await loadSettings()
  const [row] = await base().where(eq(workOrder.id, id)).limit(1)
  return row ? toRow(row, settings) : null
}

export async function getNeighbours(id: number): Promise<{ previousId: number | null; nextId: number | null }> {
  const [current] = await db
    .select({ year: workOrder.tiYear, seq: workOrder.tiSeq })
    .from(workOrder)
    .where(eq(workOrder.id, id))
    .limit(1)
  if (!current) return { previousId: null, nextId: null }

  const after = or(gt(workOrder.tiYear, current.year), and(eq(workOrder.tiYear, current.year), gt(workOrder.tiSeq, current.seq))) as SQL
  const before = or(lt(workOrder.tiYear, current.year), and(eq(workOrder.tiYear, current.year), lt(workOrder.tiSeq, current.seq))) as SQL

  const [[prev], [next]] = await Promise.all([
    db.select({ id: workOrder.id }).from(workOrder).where(before).orderBy(desc(workOrder.tiYear), desc(workOrder.tiSeq)).limit(1),
    db.select({ id: workOrder.id }).from(workOrder).where(after).orderBy(...tiOrder).limit(1),
  ])
  return { previousId: prev?.id ?? null, nextId: next?.id ?? null }
}

/** Latest Work Order (by TI number) with the same Work Order Number. */
export async function latestForWoNumber(woNumber: string) {
  const [row] = await db
    .select({ customer: workOrder.customer, poNumber: workOrder.poNumber, poDate: workOrder.poDate })
    .from(workOrder)
    .where(eq(workOrder.woNumber, woNumber))
    .orderBy(desc(workOrder.tiYear), desc(workOrder.tiSeq))
    .limit(1)
  return row ?? null
}

export async function searchWorkOrders(q: string): Promise<WorkOrderRow[]> {
  const settings = await loadSettings()
  const term = `%${escapeLike(q)}%`
  const rows = await base()
    .where(
      q
        ? or(
            ilike(workOrder.tiNumber, term),
            ilike(workOrder.woNumber, term),
            ilike(workOrder.customer, term),
            ilike(workOrder.poNumber, term),
            ilike(item.itemCode, term),
          )
        : undefined,
    )
    .orderBy(desc(workOrder.tiYear), desc(workOrder.tiSeq))
    .limit(25)
  return rows.map((r) => toRow(r, settings))
}

export async function suggestItems(q: string) {
  const term = `${escapeLike(q)}%`
  return db
    .select({ itemCode: item.itemCode, customerPartCode: item.customerPartCode, ctType: item.ctType })
    .from(item)
    .where(q ? ilike(item.itemCode, term) : undefined)
    .orderBy(asc(item.itemCode))
    .limit(12)
}

export async function suggestCustomers(q: string): Promise<string[]> {
  const term = `%${escapeLike(q)}%`
  const rows = await db.execute<{ name: string }>(sql`
    SELECT name FROM (
      SELECT customer AS name FROM work_order
      UNION SELECT default_customer FROM item WHERE default_customer IS NOT NULL
    ) c
    WHERE name ILIKE ${term}
    ORDER BY name LIMIT 12`)
  return rows.rows.map((r) => r.name)
}

export async function suggestPoNumbers(q: string, customer?: string): Promise<string[]> {
  const term = `${escapeLike(q)}%`
  const rows = await db
    .selectDistinct({ poNumber: workOrder.poNumber })
    .from(workOrder)
    .where(and(ilike(workOrder.poNumber, term), customer ? eq(workOrder.customer, customer) : undefined))
    .limit(12)
  return rows.flatMap((r) => (r.poNumber ? [r.poNumber] : []))
}

export async function findItemByCode(code: string) {
  const [row] = await db.select().from(item).where(eq(item.itemCode, code)).limit(1)
  return row ?? null
}
