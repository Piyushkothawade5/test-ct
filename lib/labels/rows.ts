import type { CoreSlot } from '@/lib/items/types'
import type { LabelSource } from './types'

/** Plain printable characters only; everything else becomes a space. */
export function clean(value: unknown): string {
  return String(value ?? '')
    .replace(/[^\x20-\x7e]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const present = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== ''

export function isActiveCore(core: CoreSlot): boolean {
  return (
    present(core.ratio) ||
    present(core.burdenVa) ||
    present(core.accuracyClass) ||
    present(core.isf) ||
    present(core.kneePointVoltage) ||
    present(core.maxRct) ||
    present(core.maxExcitationCurrent) ||
    present(core.secTerminalMarking) ||
    present(core.wireColour) ||
    core.windings.some((w) => w.turns > 0)
  )
}

type ParsedClass = { cls: string; tap: number | null }

function normaliseClass(raw: string): string | null {
  const text = raw.replace(/^\s*(class|cl)\b\.?\s*/i, '').trim()
  const protection = text.match(/\b(\d+(?:\.\d+)?P\d+|P\d{2,}|PS|PX|PR|TPX|TPY|TPZ)\b/i)
  if (protection) {
    const p = protection[1].toUpperCase()
    const reversed = p.match(/^P(\d)(\d+)$/)
    return reversed ? `${reversed[1]}P${reversed[2]}` : p
  }
  const metering = text.match(/\b(\d+(?:\.\d+)?S)\b/i)
  if (metering) return metering[1].toUpperCase()
  const plain = text.match(/(?<![\d.])(\d+(?:\.\d+)?)(?!\s*(?:VA|A|V|kV|kA|Hz|SEC)\b)/i)
  return plain ? plain[1] : null
}

export function parseClasses(value: string | null): ParsedClass[] {
  if (!present(value)) return []
  return String(value)
    .split(/[,;&]|\band\b/i)
    .map((part) => {
      const [left, at] = part.split('@')
      const cls = normaliseClass(left)
      const tap = at ? Number(at.match(/[\d.]+/)?.[0]) : NaN
      return cls ? { cls, tap: Number.isFinite(tap) ? tap : null } : null
    })
    .filter((c): c is ParsedClass => c !== null)
}

function classForTap(classes: ParsedClass[], primary: number, index: number, total: number): string | null {
  if (!classes.length) return null
  const tied = classes.find((c) => c.tap !== null && c.tap === primary)
  if (tied) return tied.cls
  if (classes.length === 1) return classes[0].cls
  if (index === total - 1) return classes[classes.length - 1].cls
  return classes[Math.min(index, classes.length - 1)].cls
}

export function terminalNames(core: CoreSlot, coreNo: number, rows: number): string[] {
  const text = `${core.secTerminalMarking ?? ''} ${core.wireColour ?? ''}`
  const found: string[] = []
  for (const match of text.matchAll(/(?:\d)?S([1-5])/gi)) {
    const name = `${coreNo}S${match[1]}`
    if (!found.includes(name)) found.push(name)
  }
  const needed = Math.min(5, Math.max(2, rows + 1))
  let next = found.length ? Math.max(...found.map((n) => Number(n.slice(-1)))) + 1 : 1
  while (found.length < needed && next <= 5) {
    const name = `${coreNo}S${next}`
    if (!found.includes(name)) found.push(name)
    next += 1
  }
  return found
}

/** The one-line text for each tap of one core. */
function coreRows(core: CoreSlot, coreNo: number, fallbackRatio: string): string[] {
  const ratio = clean(core.ratio) || clean(fallbackRatio)
  if (!ratio) return []

  const [left, right] = ratio.split('/')
  const primaries = (left.match(/\d+(?:\.\d+)?/g) ?? []).map(Number).filter((n) => n > 0)
  const secondary = right?.match(/\d+(?:\.\d+)?/)?.[0]
  const splittable = primaries.length > 0 && secondary !== undefined
  const taps = splittable ? [...new Set(primaries)].sort((a, b) => a - b).slice(0, 4) : [null]
  const terminals = terminalNames(core, coreNo, taps.length)
  const classes = parseClasses(core.accuracyClass)

  return taps.map((primary, i) => {
    const pair = `${terminals[0]}-${terminals[i + 1] ?? terminals[terminals.length - 1]}`
    const parts = [
      primary === null ? ratio.replace(/\s*([-/])\s*/g, '$1') : `${primary}/${secondary}A`,
      present(core.burdenVa) ? `${core.burdenVa} VA` : '',
      (() => {
        const cls = primary === null ? classes[0]?.cls : classForTap(classes, primary, i, taps.length)
        return cls ? `CL : ${cls}` : ''
      })(),
      present(core.isf) ? `ISF : ${core.isf}` : '',
      present(core.kneePointVoltage) ? String(core.kneePointVoltage) : '',
      present(core.maxRct) ? `RCT : ${core.maxRct}` : '',
      present(core.maxExcitationCurrent) ? String(core.maxExcitationCurrent) : '',
    ].filter(Boolean)
    return clean(`${pair} : ${parts.join(', ')}`)
  })
}

export function tapRows(source: Pick<LabelSource, 'cores' | 'ratioText'>): string[] {
  const rows = source.cores.flatMap((core, i) => (isActiveCore(core) ? coreRows(core, i + 1, source.ratioText) : []))
  if (rows.length) return rows.slice(0, 12)
  return [`RATIO : ${clean(source.ratioText) || '-'}`]
}

/** The layout number (rows-01 .. rows-12) for an item. */
export function rowCountFor(source: Pick<LabelSource, 'cores' | 'ratioText'>): number {
  return Math.min(12, Math.max(1, tapRows(source).length))
}

export function labelValues(source: LabelSource, serial: string): Record<string, string> {
  const first = source.cores.find(isActiveCore)
  const ratio = clean(source.ratioText) || clean(first?.ratio)
  const taps = tapRows(source)
  const values: Record<string, string> = {
    mfg: 'Mfg : Shubhada Polymers Product Pvt Ltd, Nashik',
    serial: clean(serial),
    itemNo: clean(source.itemNo) || '-',
    ctr: ratio.replace(/\s*([-/])\s*/g, '$1'),
    wireColour: clean(first?.wireColour) || '*Secondary terminals must not be open-circuited',
    il: clean(source.bil),
    stc: clean(source.stc),
    freq: clean(source.frequency),
    insCl: clean(source.insulationClass),
    refStd: clean(source.referenceStandard.replace(/:/g, ' ')),
    mfgYear: source.year || String(new Date().getFullYear()),
    origin: 'Made in India',
    drg: '',
  }
  taps.forEach((t, i) => {
    values[`tap${i + 1}`] = t
  })
  return values
}

/** Replaces {{field}} placeholders. Unknown or empty fields become blank. */
export function fillText(text: string, values: Record<string, string>): string {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => values[key] ?? '')
}
