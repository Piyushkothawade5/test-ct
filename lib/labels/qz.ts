'use client'

type Qz = {
  api: { setPromiseType(fn: (resolver: (resolve: (v?: unknown) => void, reject: (e?: unknown) => void) => void) => Promise<unknown>): void }
  websocket: {
    isActive(): boolean
    connect(options?: { retries?: number; delay?: number }): Promise<void>
    getConnectionInfo?(): { host?: string; port?: number; secure?: boolean }
  }
  security: {
    setCertificatePromise(fn: (resolve: (cert?: string) => void, reject: (e: unknown) => void) => void): void
    setSignatureAlgorithm(algorithm: string): void
    setSignaturePromise(fn: (toSign: string) => (resolve: (sig?: string) => void, reject: (e: unknown) => void) => void): void
  }
  printers: { find(): Promise<string | string[]>; getDefault(): Promise<string> }
  configs: { create(printer: string, options?: Record<string, unknown>): unknown }
  print(config: unknown, data: unknown[]): Promise<void>
  version?: string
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

/** Every step is logged so a failed print says where it stopped in the browser console. */
export const qzLog = (step: string, detail?: unknown) => console.info(`[qz] ${step}`, detail ?? '')

let ready: Promise<Qz> | null = null

async function load(): Promise<Qz> {
  qzLog('loading qz-tray module')
  const mod = (await import('qz-tray')) as unknown as Partial<{ default: Qz }> & Qz
  const qz: Qz = mod.default ?? mod

  // Same as the working label-designer repo: give QZ an explicit native Promise factory.
  qz.api.setPromiseType((resolver) => new Promise(resolver))

  if (SIGNING) {
    qzLog('security: signed mode')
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
    qzLog('security: unsigned mode (QZ Tray will ask to allow this site)')
    qz.security.setCertificatePromise((resolve) => resolve())
    qz.security.setSignaturePromise(() => (resolve) => resolve())
  }
  qzLog('qz-tray module ready', { version: qz.version })
  return qz
}

/** Connects to QZ Tray running on this computer. */
export async function connectQz(): Promise<Qz> {
  ready ??= load().catch((error) => {
    ready = null
    throw error
  })
  const qz = await ready
  if (!qz.websocket.isActive()) {
    qzLog('connecting to QZ Tray websocket')
    try {
      await qz.websocket.connect({ retries: 1, delay: 1 })
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      qzLog('websocket connect FAILED', reason)
      throw new Error(
        `Could not reach QZ Tray on this computer (${reason}). Check that QZ Tray is running in the system tray` +
          (window.location.protocol === 'https:' ? ', and that its secure (wss) certificate is trusted by this browser.' : '.'),
      )
    }
  }
  qzLog('websocket active', qz.websocket.getConnectionInfo?.())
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
  qzLog('printers found', { printers, defaultPrinter })
  return { printers, defaultPrinter }
}

type PrintJob = { printer: string; pdfBase64: string; widthMm: number; heightMm: number; dpi: number; jobName: string }

/** Sends the label PDF to the printer at the label size, with no margins. */
export async function printPdfWithQz({ printer, pdfBase64, widthMm, heightMm, dpi, jobName }: PrintJob) {
  const qz = await connectQz()
  const options: Record<string, unknown> = {
    size: { width: Number(widthMm), height: Number(heightMm) },
    units: 'mm',
    margins: 0,
    colorType: 'blackwhite',
    jobName,
    ...(RASTERIZE_AT_PRINTER_DPI
      ? { scaleContent: false, rasterize: true, density: Number(dpi), interpolation: 'nearest-neighbor' }
      : { scaleContent: true }),
  }
  qzLog('sending job to printer', { printer, options, pdfBase64Length: pdfBase64?.length })
  if (!pdfBase64) throw new Error('The server returned an empty PDF.')
  const config = qz.configs.create(printer, options)
  await qz.print(config, [{ type: 'pixel', format: 'pdf', flavor: 'base64', data: pdfBase64 }])
  qzLog('QZ Tray accepted the job')
}

/**
 * A 100 x 35 mm "QZ TEST PRINT" label built into the page.
 * It uses no server action and no database, so it proves on its own whether
 * this browser can reach QZ Tray and whether QZ Tray can reach the printer.
 */
const TEST_LABEL_PDF_BASE64 =
  'JVBERi0xLjcKJYGBgYEKCjYgMCBvYmoKPDwKL0ZpbHRlciAvRmxhdGVEZWNvZGUKL0xlbmd0aCAyOTIKPj4Kc3RyZWFtCniclZHLSkNBDIb38xSzFnrM5DoBEaw96sKNOjtxIW290SIV0dc3p5aKKFgZyPzJnzBfmFWCPJzL01Tye7q+CT0LOdRKlk7V0QtRlYpq9ZfKdLltH+LPdLiGWK2rxlDEuAIVKXmR0LArKF4ZpbhWoV3bIMoP6SpdpFUat80WL/dp/2y+eJu/Pk5vR+PnxWxkEFMVrHpGyO0uIed2vmUs1kGYXw9SVuxIEYENmcFZclumAylyhCDMIiQcCgTZuRc+zO0ptb3Utz9h3Bi1omjNvhMLeRfbAjnZp7VmYVdFMNcTEwQlLdpHjiqhgs1Yq7oRHgfnhjvcYh6exRTqONz+H+QIABXiB3RH8uLd9rfW/LZGp0JAEBgVo4sG/IlOvoF8AKXIi8oKZW5kc3RyZWFtCmVuZG9iagoKNyAwIG9iago8PAovRmlsdGVyIC9GbGF0ZURlY29kZQovVHlwZSAvT2JqU3RtCi9OIDUKL0ZpcnN0IDI2Ci9MZW5ndGggNDExCj4+CnN0cmVhbQp4nNVTS2vcMBC+61fMMTkkeljWoywL+7BbKCEhKbQk5ODYYnFZpGJrS/rvO2NvUrYQcs5hkGbmm5f0jQQBCrSGAqwDDWWhoAQjPSwWjH/78ysAv2l2YWT8a9+N8IBeAbfwyPgmHWIGyZZL9g+7aXKzTzs2B4Ek8AviZkjdoQ0DLOqqroWwQgijUYwQaovnBsWjKNTRpxzeUaw+CtpsIUSxQl89i7FzDPknbHmMr/BErCHMdsZqN+uvdalWNedQ7/Xjl4xfpW7b5ABn209KKCOVLKTQpRb35/gcQ2hy+rjDTf33Kb454ck/1ylmxu8OT3lSySgZXzdjIA/wL2H/O+S+bS7Wad8xXsU2dX3cAf/ex1Uc+xfDaVpiDXFnCEStiTz8NozpMLTIJsJN6elyWuHCCu/wDazzyOIp7j+At1oZp0rj3gDQrzhRemeOAOyM/7h++hnaqSKp1XP+fJfphWYD2a5C1zfr9Iy7IWibXHGpjS6N8crLonAWvL9UUmFmrUrpDRbA9VnFmDIt1LRKMePEpJnjemHmvyR34NsKZW5kc3RyZWFtCmVuZG9iagoKOCAwIG9iago8PAovU2l6ZSA5Ci9Sb290IDIgMCBSCi9JbmZvIDMgMCBSCi9GaWx0ZXIgL0ZsYXRlRGVjb2RlCi9UeXBlIC9YUmVmCi9MZW5ndGggMzkKL1cgWyAxIDIgMiBdCi9JbmRleCBbIDAgOSBdCj4+CnN0cmVhbQp4nBXEMQ4AMAgDsQsgde2H6dcp8WBgJjjg5MKlK3FB6i0ffF8RA0gKZW5kc3RyZWFtCmVuZG9iagoKc3RhcnR4cmVmCjg5NAolJUVPRg=='

/** Prints the built-in test label. Nothing but the browser, QZ Tray and the printer is involved. */
export async function printQzTestLabel(printer: string) {
  qzLog('TEST PRINT starting', { printer })
  await printPdfWithQz({
    printer,
    pdfBase64: TEST_LABEL_PDF_BASE64,
    widthMm: 100,
    heightMm: 35,
    dpi: 203,
    jobName: 'QZ test label',
  })
  qzLog('TEST PRINT sent')
}
