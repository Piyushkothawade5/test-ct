export type WorkOrderRow = {
  id: number
  tiNumber: string
  tiChecked: boolean
  /** Id of the Technical Instruction created for this Work Order, when loaded by the list. */
  tiId?: number | null
  itemId: number
  itemCode: string
  ctType: string | null
  woNumber: string
  customer: string
  poNumber: string | null
  poDate: string | null
  poItemNumber: string | null
  quantity: number
  customerPartCode: string | null
  /** Generated from the item master; never stored on the Work Order. */
  specification: string
  specificationNote: string | null
  serialPrefix: string | null
  serialStart: number | null
  serialEnd: number | null
  serialLabel: string | null
  serialManual: boolean
  updatedAt: string
}

export type WorkOrderInput = {
  itemCode: string
  woNumber: string
  customer: string
  poNumber: string
  poDate: string
  poItemNumber: string
  quantity: number | null
  specificationNote: string
  /** Manual serial override (first serial number of the range); null keeps the generated range. */
  serialStart: number | null
}

export const CELL_FIELDS = [
  'woNumber',
  'customer',
  'poNumber',
  'poDate',
  'poItemNumber',
  'quantity',
  'specificationNote',
  'serialStart',
] as const
export type CellField = (typeof CELL_FIELDS)[number]

/** Order fields become read-only once the linked TI is checked; traceability fields stay editable. */
export const TRACEABILITY_FIELDS: CellField[] = ['specificationNote', 'serialStart']

export const fieldLabels: Record<keyof WorkOrderInput, string> = {
  itemCode: 'Our Item Code',
  woNumber: 'Work Order Number',
  customer: 'Customer',
  poNumber: 'PO Number',
  poDate: 'PO Date',
  poItemNumber: 'PO Item Number',
  quantity: 'Quantity',
  specificationNote: 'Specification note',
  serialStart: 'Serial start',
}

export type DerivedPreview = {
  itemId: number
  itemCode: string
  ctType: string | null
  customerPartCode: string | null
  defaultCustomer: string | null
  specification: string
  serialLabel: string | null
  serialStart: number | null
  serialEnd: number | null
  serialManual: boolean
  serialError: string | null
}

export type WorkOrderActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; error: string; fieldErrors?: Record<string, string> }
