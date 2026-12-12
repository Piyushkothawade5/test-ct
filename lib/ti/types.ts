import type { CoreSlot } from '@/lib/items/types'

export const TI_STATUSES = ['pending_check', 'checked', 'rejected'] as const
export type TiStatus = (typeof TI_STATUSES)[number]

export const tiStatusLabels: Record<TiStatus, string> = {
  pending_check: 'Pending check',
  checked: 'Checked',
  rejected: 'Rejected',
}

/** The part of a TI that people may edit; everything else is copied from the Work Order and Item master. */
export type TiSpec = {
  bil: string
  frequencyHz: number | null
  stc: string
  secondaryTerminal: string
  dimensions: string
  referenceStandard: string
  insulationClass: string
  gaDrawing: string
}

export type TiElectrical = {
  primaryRatios: number[]
  secondaryRatios: number[]
  ratedVoltage: string
}

export type TiOrder = {
  customerName: string
  customerOrderNumber: string
  customerOrderDate: string | null
  woNumber: string
  poItemNumber: string
  quantity: number
  itemCode: string
  customerPartCode: string
  ctType: string
  serialLabel: string
}

/** Frozen copy of the item data, so later Item master edits never change an issued TI. */
export type TiData = {
  order: TiOrder
  electrical: TiElectrical
  cores: CoreSlot[]
  spec: TiSpec
  /** Item master values used for calculated values at the time the TI was created. */
  item: {
    primaryTurns: number | null
    primaryCopper: string
    former: string
    primaryLengthMm: number | null
    primaryWeightKg: number | null
    totalWeightKg: number | null
  }
}

export type TiCorrection = { field: string; message: string; suggested?: string }

export type TiRow = {
  id: number
  workOrderId: number
  tiNumber: string
  tiDate: string
  status: TiStatus
  revision: number
  revisionNote: string | null
  note: string | null
  data: TiData
  corrections: TiCorrection[]
  rejectionNote: string | null
  createdById: string | null
  preparedBy: { id: string; name: string; initials: string | null } | null
  preparedAt: string | null
  checkedBy: { id: string; name: string; initials: string | null } | null
  checkedAt: string | null
  approver: { id: string; name: string; initials: string | null } | null
  updatedAt: string
}

export type TiListRow = {
  id: number
  tiNumber: string
  tiDate: string
  status: TiStatus
  revision: number
  workOrderId: number
  woNumber: string
  customer: string
  itemCode: string
  ctType: string | null
  quantity: number
  preparedByName: string | null
  updatedAt: string
}

export type TiInput = {
  note: string
  electrical: TiElectrical
  spec: TiSpec
  cores: CoreSlot[]
}

export type TiResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; error: string; fieldErrors?: Record<string, string> }

/** Fields a checker can send back for correction. */
export const correctionFields: { value: string; label: string }[] = [
  { value: 'electrical.primaryRatios', label: 'Ratio: primary' },
  { value: 'electrical.secondaryRatios', label: 'Ratio: secondary' },
  { value: 'electrical.ratedVoltage', label: 'Rated voltage' },
  { value: 'spec.bil', label: 'BIL' },
  { value: 'spec.frequencyHz', label: 'Frequency' },
  { value: 'spec.stc', label: 'STC' },
  { value: 'spec.secondaryTerminal', label: 'Secondary terminal' },
  { value: 'spec.dimensions', label: 'Dimensions' },
  { value: 'spec.referenceStandard', label: 'Reference standard' },
  { value: 'spec.insulationClass', label: 'Insulation class' },
  { value: 'spec.gaDrawing', label: 'GA drawing' },
  { value: 'cores.0', label: 'Core 1' },
  { value: 'cores.1', label: 'Core 2' },
  { value: 'cores.2', label: 'Core 3' },
  { value: 'note', label: 'Notes' },
]
