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

export type Conductor = { swg: number; quantity: number }

export type WindingSegment = {
  segment: WindingSegmentName
  turns: number
  conductors: Conductor[]
}

/** One CT core with its particulars, matching the "Core 1 / Core 2 / Core 3" columns of the design sheet. */
export type CoreSlot = {
  ratio: string | null
  burdenVa: number | null
  accuracyClass: string | null
  isf: string | null
  kneePointVoltage: number | null
  maxRct: number | null
  maxExcitationCurrent: string | null
  elements: CoreElement[]
  coreWeightKg: number | null
  secTerminalMarking: string | null
  windings: WindingSegment[]
  secCopperWeightKg: number | null
  finishedCoreDim: string | null
  secConnection: string | null
  wireLengthMm: number | null
  wireColour: string | null
}

export const emptyCoreSlot = (): CoreSlot => ({
  ratio: null,
  burdenVa: null,
  accuracyClass: null,
  isf: null,
  kneePointVoltage: null,
  maxRct: null,
  maxExcitationCurrent: null,
  elements: [],
  coreWeightKg: null,
  secTerminalMarking: null,
  windings: [],
  secCopperWeightKg: null,
  finishedCoreDim: null,
  secConnection: null,
  wireLengthMm: null,
  wireColour: null,
})

export type ItemRecord = {
  id: number
  itemCode: string
  itemType: ItemType
  ctType: string | null
  customerPartCode: string | null
  defaultCustomer: string | null
  primaryRatios: number[]
  secondaryRatios: number[]
  ratedVoltage: string | null
  stc: string | null
  bil: string | null
  frequencyHz: number | null
  referenceStandard: string | null
  cores: CoreSlot[]
  dimensions: string | null
  gaDrawing: string | null
  insulationClass: string | null
  refTi: string | null
  primaryTurns: number | null
  primaryCopper: string | null
  former: string | null
  primaryLengthMm: number | null
  primaryWeightKg: number | null
  secondaryTerminal: string | null
  totalWeightKg: number | null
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
