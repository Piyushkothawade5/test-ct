'use server'

import { getWorkOrderActor } from '@/lib/work-orders/access'
import {
  latestForWoNumber,
  searchWorkOrders,
  suggestCustomers,
  suggestItems,
  suggestPoNumbers,
} from '@/lib/work-orders/queries'
import { previewDerived, saveWorkOrder, updateCell, type ServiceResult } from '@/lib/work-orders/service'
import { CELL_FIELDS, type CellField, type DerivedPreview, type WorkOrderInput, type WorkOrderRow } from '@/lib/work-orders/types'

const NO_EDIT = { ok: false as const, error: "You don't have permission to edit Work Orders." }
const NO_VIEW = { ok: false as const, error: "You don't have permission to view Work Orders." }

const q = (value: string) => String(value ?? '').trim().slice(0, 60)

export async function createWorkOrderAction(input: WorkOrderInput): Promise<ServiceResult<WorkOrderRow>> {
  const actor = await getWorkOrderActor('edit')
  if (!actor) return NO_EDIT
  return saveWorkOrder(actor.userId, input)
}

export async function updateWorkOrderAction(id: number, input: WorkOrderInput): Promise<ServiceResult<WorkOrderRow>> {
  const actor = await getWorkOrderActor('edit')
  if (!actor) return NO_EDIT
  if (!Number.isInteger(id)) return { ok: false, error: 'Invalid Work Order.' }
  return saveWorkOrder(actor.userId, input, id)
}

export async function updateCellAction(
  id: number,
  field: CellField,
  value: string | number | null,
): Promise<ServiceResult<WorkOrderRow>> {
  const actor = await getWorkOrderActor('edit')
  if (!actor) return NO_EDIT
  if (!Number.isInteger(id) || !CELL_FIELDS.includes(field)) return { ok: false, error: 'Invalid edit.' }
  return updateCell(actor.userId, id, field, value)
}

export async function previewWorkOrderAction(input: {
  itemCode: string
  quantity: number | null
  serialStart: number | null
  excludeId?: number
}): Promise<ServiceResult<DerivedPreview>> {
  const actor = await getWorkOrderActor('edit')
  if (!actor) return NO_EDIT
  return previewDerived({
    itemCode: String(input.itemCode ?? ''),
    quantity: Number.isInteger(input.quantity) ? input.quantity : null,
    serialStart: Number.isInteger(input.serialStart) ? input.serialStart : null,
    excludeId: input.excludeId,
  })
}

export async function woDefaultsAction(woNumber: string) {
  const actor = await getWorkOrderActor('edit')
  if (!actor) return null
  const value = q(woNumber)
  return value ? latestForWoNumber(value) : null
}

export async function searchWorkOrdersAction(term: string): Promise<ServiceResult<WorkOrderRow[]>> {
  const actor = await getWorkOrderActor('view')
  if (!actor) return NO_VIEW
  return { ok: true, data: await searchWorkOrders(q(term)) }
}

export async function suggestItemsAction(term: string) {
  const actor = await getWorkOrderActor('edit')
  return actor ? suggestItems(q(term)) : []
}

export async function suggestCustomersAction(term: string) {
  const actor = await getWorkOrderActor('edit')
  return actor ? suggestCustomers(q(term)) : []
}

export async function suggestPoNumbersAction(term: string, customer?: string) {
  const actor = await getWorkOrderActor('edit')
  return actor ? suggestPoNumbers(q(term), customer ? q(customer) : undefined) : []
}
