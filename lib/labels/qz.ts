'use client'

type Qz = {
  websocket: { isActive(): boolean; connect(options?: { retries?: number; delay?: number }): Promise<void> }
  security: {
    setCertificatePromise(fn: (resolve: (cert?: string) => void, reject: (e: unknown) => void) => void): void
    setSignatureAlgorithm(algorithm: string): void
    setSignaturePromise(fn: (toSign: string) => (resolve: (sig?: string) => void, reject: (e: unknown) => void) => void): void
  }
  printers: { find(): Promise<string | string[]>; getDefault(): Promise<string> }
  configs: { create(printer: string, options?: Record<string, unknown>): unknown }
  print(config: unknown, data: unknown[]): Promise<void>
}

/**
 * Signed mode is OFF by default. QZ Tray then asks once to allow this site ("Remember this decision"),
 * which is exactly how the working label-designer repo runs.
 * Turn it on (NEXT_PUBLIC_QZ_SIGNING=true) only after BOTH QZ_CERTIFICATE and QZ_PRIVATE_KEY are set on the
 * server and that certificate is installed in QZ Tray. A half-configured signed mode makes QZ reject every print.
 */
const SIGNING = process.env.NEXT_PUBLIC_QZ_SIGNING === 'true'

/**
 * OFF = send the PDF as-is and let QZ fit it to the label (the working repo's config).
 * ON  = rasterize at the printer dpi, no scaling. Only switch on once plain printing works.
 */
const RASTERIZE_AT_PRINTER_DPI = false

let ready: Promise<Qz> | null = null

async function load(): Promise<Qz> {
  const mod = (await import('qz-tray')) as unknown as Partial<{ default: Qz }> & Qz
  const qz: Qz = mod.default ?? mod

  if (SIGNING) {
    qz.security.setCertificatePromise((resolve, reject) => {
      fetch('/api/qz/certificate', { cache: 'no-store' })
        .then((r) => (r.ok ? r.text() : Promise.reject(new Error('Certificate unavailable'))))
        .then((cert) => resolve(cert || undefined), reject)
    })
    qz.security.setSignatureAlgorithm('SHA512')
    qz.security.setSignaturePromise((toSign) => (resolve, reject) => {
      fetch('/api/qz/sign', { method: 'POST', body: toSign, headers: { 'Content-Type': 'text/plain' } })
        .then((r) => (r.ok ? r.text() : Promise.reject(new Error('Signing failed'))))
        .then((sig) => resolve(sig || undefined), reject)
    })
  } else {
    qz.security.setCertificatePromise((resolve) => resolve())
    qz.security.setSignaturePromise(() => (resolve) => resolve())
  }
  return qz
}

/** Connects to QZ Tray running on this computer. */
export async function connectQz(): Promise<Qz> {
  ready ??= load().catch((error) => {
    ready = null
    throw error
  })
  const qz = await ready
  if (!qz.websocket.isActive()) await qz.websocket.connect({ retries: 1, delay: 1 })
  return qz
}

export type PrinterList = { printers: string[]; defaultPrinter: string | null }

/** Printers installed on THIS computer, plus its default printer. */
export async function listQzPrinters(): Promise<PrinterList> {
  const qz = await connectQz()
  const found = await qz.printers.find()
  const printers = Array.isArray(found) ? found : [found]
  let defaultPrinter: string | null = null
  try {
    defaultPrinter = await qz.printers.getDefault()
  } catch {
    defaultPrinter = printers[0] ?? null
  }
  return { printers, defaultPrinter }
}

type PrintJob = { printer: string; pdfBase64: string; widthMm: number; heightMm: number; dpi: number; jobName: string }

/** Sends the label PDF to the printer at the label size, with no margins. */
export async function printPdfWithQz({ printer, pdfBase64, widthMm, heightMm, dpi, jobName }: PrintJob) {
  const qz = await connectQz()
  const config = qz.configs.create(printer, {
    size: { width: widthMm, height: heightMm },
    units: 'mm',
    margins: 0,
    colorType: 'blackwhite',
    jobName,
    ...(RASTERIZE_AT_PRINTER_DPI
      ? { scaleContent: false, rasterize: true, density: dpi, interpolation: 'nearest-neighbor' }
      : { scaleContent: true }),
  })
  await qz.print(config, [{ type: 'pixel', format: 'pdf', flavor: 'base64', data: pdfBase64 }])
}
