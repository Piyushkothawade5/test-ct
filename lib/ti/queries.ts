import 'server-only'
import { alias } from 'drizzle-orm/pg-core'
import { and, asc, eq, inArray, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm'
import { db } from '@/lib/db'
import { item, technicalInstruction, user, workOrder } from '@/lib/db/schema'
import { formatTiDate } from './format'
import type { TiListRow, TiRow, TiStatus } from './types'

const prepared = alias(user, 'prepared_user')
const checked = alias(user, 'checked_user')
const approver = alias(user, 'approver_user')

const person = (u: { id: string | null; name: string | null; initials: string | null } | null) =>
  u?.id && u.name ? { id: u.id, name: u.name, initials: u.initials } : null

export async function getTi(id: number): Promise<TiRow | null> {
  const [row] = await db
    .select({
      ti: technicalInstruction,
      wo: { tiNumber: workOrder.tiNumber },
      prepared: { id: prepared.id, name: prepared.name, initials: prepared.initials },
      checked: { id: checked.id, name: checked.name, initials: checked.initials },
      approver: { id: approver.id, name: approver.name, initials: approver.initials },
    })
    .from(technicalInstruction)
    .innerJoin(workOrder, eq(workOrder.id, technicalInstruction.workOrderId))
    .leftJoin(prepared, eq(prepared.id, technicalInstruction.preparedBy))
    .leftJoin(checked, eq(checked.id, technicalInstruction.checkedBy))
    .leftJoin(approver, eq(approver.id, technicalInstruction.approverId))
    .where(eq(technicalInstruction.id, id))
    .limit(1)
  if (!row) return null
  const { ti } = row
  return {
    id: ti.id,
    workOrderId: ti.workOrderId,
    tiNumber: row.wo.tiNumber,
    tiDate: formatTiDate(ti.createdAt),
    status: ti.status,
    revision: ti.revision,
    revisionNote: ti.revisionNote,
    note: ti.note,
    data: ti.data,
    corrections: ti.corrections,
    rejectionNote: ti.rejectionNote,
    createdById: ti.createdBy,
    preparedBy: person(row.prepared),
    preparedAt: ti.preparedAt ? formatTiDate(ti.preparedAt) : null,
    checkedBy: person(row.checked),
    checkedAt: ti.checkedAt ? formatTiDate(ti.checkedAt) : null,
    approver: person(row.approver),
    updatedAt: ti.updatedAt.toISOString(),
  }
}

export type TiScope = 'all' | 'todo' | 'review'

/** TIs in TI-number order, so the oldest Work Order always comes first. */
export async function listTis(scope: TiScope): Promise<TiListRow[]> {
  let where: SQL | undefined
  // A TI is "to do" until its preparer sends it for checking, and again if a checker rejects it.
  if (scope === 'todo') {
    where = or(
      eq(technicalInstruction.status, 'rejected'),
      and(eq(technicalInstruction.status, 'pending_check'), isNull(technicalInstruction.preparedBy)),
    )
  }
  if (scope === 'review') {
    where = and(eq(technicalInstruction.status, 'pending_check'), isNotNull(technicalInstruction.preparedBy))
  }

  const rows = await db
    .select({
      ti: technicalInstruction,
      tiNumber: workOrder.tiNumber,
      woNumber: workOrder.woNumber,
      customer: workOrder.customer,
      quantity: workOrder.quantity,
      itemCode: item.itemCode,
      ctType: item.ctType,
      preparedByName: prepared.name,
    })
    .from(technicalInstruction)
    .innerJoin(workOrder, eq(workOrder.id, technicalInstruction.workOrderId))
    .innerJoin(item, eq(item.id, workOrder.itemId))
    .leftJoin(prepared, eq(prepared.id, technicalInstruction.preparedBy))
    .where(where)
    .orderBy(asc(workOrder.tiYear), asc(workOrder.tiSeq))

  return rows.map((r) => ({
    id: r.ti.id,
    tiNumber: r.tiNumber,
    tiDate: formatTiDate(r.ti.createdAt),
    status: r.ti.status,
    revision: r.ti.revision,
    workOrderId: r.ti.workOrderId,
    woNumber: r.woNumber,
    customer: r.customer,
    itemCode: r.itemCode,
    ctType: r.ctType,
    quantity: r.quantity,
    preparedByName: r.preparedByName,
    updatedAt: r.ti.updatedAt.toISOString(),
  }))
}

/** Neighbouring TIs in the same working list, for Previous / Next while working through a queue. */
export async function getTiNeighbours(id: number, statuses: TiStatus[]): Promise<{ previousId: number | null; nextId: number | null }> {
  const ids = await db
    .select({ id: technicalInstruction.id })
    .from(technicalInstruction)
    .innerJoin(workOrder, eq(workOrder.id, technicalInstruction.workOrderId))
    .where(or(inArray(technicalInstruction.status, statuses), eq(technicalInstruction.id, id)))
    .orderBy(asc(workOrder.tiYear), asc(workOrder.tiSeq))
  const index = ids.findIndex((r) => r.id === id)
  return {
    previousId: index > 0 ? ids[index - 1].id : null,
    nextId: index >= 0 && index < ids.length - 1 ? ids[index + 1].id : null,
  }
}

export async function statusCounts(): Promise<Record<TiStatus, number>> {
  const rows = await db
    .select({ status: technicalInstruction.status, count: sql<number>`count(*)::int` })
    .from(technicalInstruction)
    .groupBy(technicalInstruction.status)
  const counts: Record<TiStatus, number> = { pending_check: 0, checked: 0, rejected: 0 }
  for (const r of rows) counts[r.status] = r.count
  return counts
}
