import 'server-only'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { appSetting } from '@/lib/db/schema'

export class SettingsError extends Error {}

export type TiNumbering = { pattern: string; sequencePadding: number; fiscalYearStartMonth: number }
export type SerialRule = { pattern: string; sequencePadding: number; ctTypeCodes: Record<string, string> }
export type SpecField = { label: string; source: string; suffix?: string }

export type WorkOrderSettings = {
  ti: TiNumbering
  serial: SerialRule
  required: string[]
  specification: SpecField[]
}

async function read(key: string): Promise<unknown> {
  const [row] = await db.select({ value: appSetting.value }).from(appSetting).where(eq(appSetting.key, key)).limit(1)
  if (!row) throw new SettingsError(`Setting "${key}" is not configured. Ask an administrator to set it up.`)
  return row.value
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export async function loadSettings(): Promise<WorkOrderSettings> {
  const [ti, serial, required, specification] = await Promise.all([
    read('ti.numbering'),
    read('serial.rule'),
    read('workorder.required'),
    read('workorder.specification'),
  ])

  if (
    !isObject(ti) ||
    typeof ti.pattern !== 'string' ||
    !ti.pattern.includes('{seq}') ||
    typeof ti.sequencePadding !== 'number' ||
    typeof ti.fiscalYearStartMonth !== 'number' ||
    ti.fiscalYearStartMonth < 1 ||
    ti.fiscalYearStartMonth > 12
  ) {
    throw new SettingsError('The TI numbering setting is invalid.')
  }
  if (
    !isObject(serial) ||
    typeof serial.pattern !== 'string' ||
    !serial.pattern.includes('{seq}') ||
    typeof serial.sequencePadding !== 'number' ||
    !isObject(serial.ctTypeCodes)
  ) {
    throw new SettingsError('The serial number rule setting is invalid.')
  }
  if (!Array.isArray(required) || !Array.isArray(specification)) {
    throw new SettingsError('The Work Order field settings are invalid.')
  }

  return {
    ti: ti as unknown as TiNumbering,
    serial: serial as unknown as SerialRule,
    required: required.filter((v): v is string => typeof v === 'string'),
    specification: specification as SpecField[],
  }
}
