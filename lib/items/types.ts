export const ITEM_TYPES = ['CT', 'VT'] as const
export type ItemType = (typeof ITEM_TYPES)[number]

export const itemTypeLabels: Record<ItemType, string> = {
  CT: 'CT (standard)',
  VT: 'VT (non-standard)',
}

export const WINDING_SEGMENTS = ['S1-S2', 'S2-S3', 'S3-S4', 'S4-S5'] as const
export type WindingSegmentName = (typeof WINDING_SEGMENTS)[number]

export const CORE_SLOT_COUNT = 3

export type CircularCoreElement = {
  shape: 'circular'
  material: string
  notes?: string | null
  innerDiameter: number
  outerDiameter: number
  height: number
}

export type RectangularCoreElement = {
  shape: 'rectangular'
  material: string
  notes?: string | null
  innerWidth: number
  innerHeight: number
  outerWidth: number
  outerHeight: number
  stackHeight: number
}

export type CoreElement = CircularCoreElement | RectangularCoreElement

export type CoreSlot = { elements: CoreElement[] }

export type Conductor = { swg: number; quantity: number }

export type WindingSegment = {
  segment: WindingSegmentName
  turns: number
  conductors: Conductor[]
}

export type ItemRecord = {
  id: number
  itemCode: string
  itemType: ItemType
  ctType: string | null
  customerPartCode: string | null
  defaultCustomer: string | null
  primaryRatios: number[]
  secondaryRatios: number[]
  cores: CoreSlot[]
  windings: WindingSegment[]
  bil: string | null
  frequencyHz: number | null
  stc: string | null
  secondaryConnection: string | null
  wireLengthMm: number | null
  wireColour: string | null
  secondaryTerminal: string | null
  dimensions: string | null
  referenceStandard: string | null
  insulationClass: string | null
  gaDrawing: string | null
  updatedAt: string
  drawing: { fileName: string; mimeType: string; sizeBytes: number } | null
}

export type ItemListRow = {
  id: number
  itemCode: string
  itemType: ItemType
  ctType: string | null
  customerPartCode: string | null
  defaultCustomer: string | null
  primaryRatios: number[]
  secondaryRatios: number[]
  hasDrawing: boolean
}

export type ReferenceOptions = {
  swgGauges: { gauge: number; diameterMm: string }[]
  coreMaterials: string[]
}

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; error: string; fieldErrors?: Record<string, string> }
