'use client'

type Qz = {
  websocket: { isActive(): boolean; connect(options?: { retries?: number; delay?: number }): Promise<void> }
  security: {
    setCertificatePromise(fn: (resolve: (cert?: string) => void, reject: (e: unknown) => void) => void): void
    setSignatureAlgorithm(algorithm: string): void
    setSignaturePromise(fn: (toSign: string) => (resolve: (sig?: string) => void, reject: (e: unknown) => void) => void): void
  }
  printers: { find(): Promise<string[]>; getDefault(): Promise<string> }
  configs: { create(printer: string, options?: Record<string, unknown>): unknown }
  print(config: unknown, data: unknown[]): Promise<void>
}

let ready: Promise<Qz> | null = null

async function load(): Promise<Qz> {
  const qz = ((await import('qz-tray')) as unknown as { default: Qz }).default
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
  return qz
}

/** Connects to QZ Tray running on this computer. */
export async function connectQz(): Promise<Qz> {
  ready ??= load()
  const qz = await ready
  if (!qz.websocket.isActive()) await qz.websocket.connect({ retries: 1, delay: 1 })
  return qz
}

export async function listQzPrinters(): Promise<string[]> {
  const qz = await connectQz()
  return qz.printers.find()
}

type PrintJob = { printer: string; pdfBase64: string; widthMm: number; heightMm: number; dpi: number; jobName: string }

/** Sends the label PDF to a thermal printer at its exact label size, with no margins or scaling. */
export async function printPdfWithQz({ printer, pdfBase64, widthMm, heightMm, dpi, jobName }: PrintJob) {
  const qz = await connectQz()
  const config = qz.configs.create(printer, {
    size: { width: widthMm, height: heightMm },
    units: 'mm',
    margins: 0,
    scaleContent: false,
    rasterize: true,
    density: dpi,
    colorType: 'blackwhite',
    interpolation: 'nearest-neighbor',
    jobName,
  })
  await qz.print(config, [{ type: 'pixel', format: 'pdf', flavor: 'base64', data: pdfBase64 }])
}
