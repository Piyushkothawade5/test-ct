/** The serial `offset` places after the first one, keeping the same prefix and zero padding. */
export function nthSerial(first: string, offset: number): string {
  const match = first.match(/^(.*?)(\d+)$/)
  if (!match) return offset === 0 ? first : `${first}${offset + 1}`
  const [, prefix, digits] = match
  return `${prefix}${String(Number(digits) + offset).padStart(digits.length, '0')}`
}
