import { z } from 'zod'
import { CORE_SLOT_COUNT, WINDING_SEGMENTS } from './types'

export const ITEM_CODE_PATTERN = /^[0-9]{1,12}$/

const dim = z.number().positive('Must be greater than 0').max(10000, 'Too large')
const optionalText = (max = 120) =>
  z
    .string()
    .trim()
    .max(max, `Max ${max} characters`)
    .nullish()
    .transform((v) => (v ? v : null))
const optionalInt = (max: number) => z.number().int('Whole number').positive().max(max).nullish().transform((v) => v ?? null)

const notes = z.string().trim().max(300).nullish().transform((v) => (v ? v : null))
const material = z.string().trim().min(1, 'Material is required').max(60)

const circular = z
  .object({
    shape: z.literal('circular'),
    material,
    notes,
    innerDiameter: dim,
    outerDiameter: dim,
    height: dim,
  })
  .refine((e) => e.outerDiameter > e.innerDiameter, {
    message: 'OD must be greater than ID',
    path: ['outerDiameter'],
  })

const rectangular = z
  .object({
    shape: z.literal('rectangular'),
    material,
    notes,
    innerWidth: dim,
    innerHeight: dim,
    outerWidth: dim,
    outerHeight: dim,
    stackHeight: dim,
  })
  .refine((e) => e.outerWidth > e.innerWidth, { message: 'Outer width must exceed inner width', path: ['outerWidth'] })
  .refine((e) => e.outerHeight > e.innerHeight, { message: 'Outer height must exceed inner height', path: ['outerHeight'] })

const coreElement = z.discriminatedUnion('shape', [circular, rectangular])

const conductor = z.object({
  swg: z.number().int().min(0).max(50),
  quantity: z.number().int('Whole number').min(1).max(100),
})

const winding = z.object({
  segment: z.enum(WINDING_SEGMENTS),
  turns: z.number().int('Whole number').min(1).max(100000),
  conductors: z.array(conductor).min(1, 'Add at least one conductor').max(10),
})

const ratioList = z.array(z.number().positive('Ratios must be positive').max(1_000_000)).max(10)

export const itemInputSchema = z
  .object({
    itemCode: z.string().trim().regex(ITEM_CODE_PATTERN, 'Digits only, up to 12'),
    itemType: z.literal('CT', { message: 'Only CT items can be created right now' }),
    ctType: optionalText(60),
    customerPartCode: optionalText(60),
    defaultCustomer: optionalText(120),
    primaryRatios: ratioList,
    secondaryRatios: ratioList,
    cores: z
      .array(z.object({ elements: z.array(coreElement).max(10) }))
      .length(CORE_SLOT_COUNT),
    windings: z.array(winding).max(WINDING_SEGMENTS.length),
    bil: optionalText(60),
    frequencyHz: optionalInt(1000),
    stc: optionalText(60),
    secondaryConnection: optionalText(120),
    wireLengthMm: optionalInt(100000),
    wireColour: optionalText(60),
    secondaryTerminal: optionalText(120),
    dimensions: optionalText(120),
    referenceStandard: optionalText(60),
    insulationClass: optionalText(20),
    gaDrawing: optionalText(60),
  })
  .strict()
  .refine((v) => new Set(v.windings.map((w) => w.segment)).size === v.windings.length, {
    message: 'Each winding segment can only appear once',
    path: ['windings'],
  })

export type ItemInput = z.infer<typeof itemInputSchema>

export function flattenIssues(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = issue.path.join('.')
    if (!out[key]) out[key] = issue.message
  }
  return out
}
