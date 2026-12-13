'use client'

import { useCallback, useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { Alert, App, Button, Card, Flex, Input, InputNumber, Select, Space, Tag, Typography } from 'antd'
import { ArrowLeftOutlined, PrinterOutlined, ReloadOutlined } from '@ant-design/icons'
import { completeLabelPrintAction, prepareLabelPrintAction, prepareReprintAction, type PrepareResult } from '@/app/actions/label-print'
import { listQzPrinters, printPdfWithQz } from '@/lib/labels/qz'
import { nthSerial } from '@/lib/labels/serials'
import type { LabelTemplate } from '@/lib/labels/types'
import { LabelUnlock, type UnlockRequestInfo } from './label-unlock'

const LabelCanvas = dynamic(() => import('./label-canvas').then((m) => m.LabelCanvas), { ssr: false })

const PRINTER_KEY = 'label-printer'
const DPI_KEY = 'label-printer-dpi'

type Props = {
  tiId: number
  tiNumber: string
  itemCode: string
  template: LabelTemplate
  values: Record<string, string>
  nextSerial: string
  printed: number
  total: number
  firstSerial: string
  printedSerials: { serial: string; printCount: number }[]
  request: UnlockRequestInfo | null
}

function readStored(key: string) {
  return typeof window === 'undefined' ? null : window.localStorage.getItem(key)
}

export function LabelPrint({ tiId, tiNumber, itemCode, template, values, nextSerial, printed, total, firstSerial, printedSerials, request }: Props) {
  const router = useRouter()
  const { message } = App.useApp()
  const left = Math.max(0, total - printed)
  const locked = left === 0
  const [quantity, setQuantity] = useState(Math.min(left, 1) || 1)
  const [copies, setCopies] = useState(1)
  const [drg, setDrg] = useState('')
  const [chosenPrinter, setChosenPrinter] = useState<string | undefined>(template.printerName ?? undefined)
  const [dpi, setDpi] = useState<number>(203)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const storedPrinter = readStored(PRINTER_KEY)
    const storedDpi = Number(readStored(DPI_KEY))
    if (storedPrinter) setChosenPrinter(storedPrinter)
    if (storedDpi) setDpi(storedDpi)
  }, [])

  const { data, error: qzError, isLoading, mutate } = useSWR('qz-printers', listQzPrinters, { shouldRetryOnError: false, revalidateOnFocus: false })
  const printers = data?.printers ?? []
  // A remembered or template printer name may not exist on THIS computer. Use it only if QZ lists it,
  // otherwise fall back to this computer's default printer (same as the working label-designer repo).
  const printer = chosenPrinter && printers.includes(chosenPrinter) ? chosenPrinter : (data?.defaultPrinter ?? printers[0])

  const choosePrinter = (name: string) => {
    setChosenPrinter(name)
    window.localStorage.setItem(PRINTER_KEY, name)
  }
  const chooseDpi = (value: number) => {
    setDpi(value)
    window.localStorage.setItem(DPI_KEY, String(value))
  }

  const send = useCallback(
    async (prepare: () => Promise<PrepareResult>) => {
      if (!printer) return
      setBusy(true)
      const prepared = await prepare()
      if (!prepared.ok) {
        message.error(prepared.error)
        setBusy(false)
        router.refresh()
        return
      }
      const range = `${prepared.serials[0]}${prepared.serials.length > 1 ? ` to ${prepared.serials.at(-1)}` : ''}`
      try {
        await printPdfWithQz({
          printer,
          pdfBase64: prepared.pdfBase64,
          widthMm: prepared.widthMm,
          heightMm: prepared.heightMm,
          dpi,
          jobName: `${tiNumber} ${range}`,
        })
        await completeLabelPrintAction(prepared.printId, true)
        message.success(`Sent ${prepared.serials.length * prepared.copies} labels to ${printer}: ${range}, ${prepared.copies} each.`)
      } catch (error) {
        const text = error instanceof Error ? error.message : 'Printing failed'
        await completeLabelPrintAction(prepared.printId, false, text)
        message.error(`Not printed: ${text}`)
      }
      setBusy(false)
      router.refresh()
    },
    [printer, dpi, tiNumber, message, router],
  )

  const printNew = () => send(() => prepareLabelPrintAction({ tiId, quantity, copies, drg, printerName: printer ?? null }))
  const reprint = (unlockId: number) => send(() => prepareReprintAction({ unlockId, drg, printerName: printer ?? null }))

  const canPrint = !!printer && !template.isDefault && template.requiresLabel && !qzError
  const lastSerial = nthSerial(firstSerial, printed + quantity - 1)

  return (
    <Flex vertical style={{ minHeight: '100vh', background: '#f5f5f5' }}>
      <Flex align="center" justify="space-between" gap={12} wrap style={{ padding: '10px 16px', background: '#fff', borderBottom: '1px solid #f0f0f0' }}>
        <Space size={12} wrap>
          <Link href={`/ti/view/${tiId}`}>
            <Button icon={<ArrowLeftOutlined />}>Back to TI</Button>
          </Link>
          <Typography.Title level={5} style={{ margin: 0 }}>
            Print labels
          </Typography.Title>
          <Tag>{tiNumber}</Tag>
          <Tag>{itemCode}</Tag>
          <Tag color="blue">rows-{String(template.rowCount).padStart(2, '0')}</Tag>
          {locked ? <Tag color="red">Locked</Tag> : null}
        </Space>
        <Link href={`/label-designer?item=${encodeURIComponent(itemCode)}&ti=${tiId}`}>
          <Button>Edit template</Button>
        </Link>
      </Flex>

      <Flex gap={16} wrap style={{ padding: 16 }} align="start">
        <Flex vertical gap={16} style={{ flex: '1 1 360px', minWidth: 0 }}>
          {template.isDefault ? (
            <Alert type="warning" showIcon title="No saved template for this item yet. Open the label designer and save one before printing." />
          ) : null}
          {!template.requiresLabel ? <Alert type="info" showIcon title="This item is marked as not needing a label." /> : null}
          <Card size="small" title={locked ? 'Last label' : `Next label: ${nextSerial}`}>
            <Flex style={{ overflow: 'auto', padding: 8 }}>
              <LabelCanvas
                elements={template.elements}
                widthMm={template.widthMm}
                heightMm={template.heightMm}
                scale={5}
                values={{ ...values, drg, serial: nextSerial }}
                preview
                barcodeValue={template.barcodeValue}
                showBarcode={template.requiresBarcode}
              />
            </Flex>
            <Typography.Text type="secondary">
              {template.widthMm} × {template.heightMm} mm
            </Typography.Text>
          </Card>
        </Flex>

        <Flex vertical gap={16} style={{ flex: '0 1 340px', minWidth: 280 }}>
          <Card size="small" title="Printer (QZ Tray)">
            <Flex vertical gap={12}>
              <Flex gap={8}>
                <Select
                  style={{ flex: 1 }}
                  placeholder={isLoading ? 'Connecting to QZ Tray' : 'Select printer'}
                  value={printer}
                  onChange={choosePrinter}
                  options={printers.map((p) => ({ value: p, label: p }))}
                  aria-label="Printer"
                />
                <Button icon={<ReloadOutlined />} aria-label="Refresh printers" onClick={() => mutate()} />
              </Flex>
              <label>
                <Typography.Text type="secondary">Printer resolution</Typography.Text>
                <Select
                  style={{ width: '100%' }}
                  value={dpi}
                  onChange={chooseDpi}
                  options={[
                    { value: 203, label: '203 dpi' },
                    { value: 300, label: '300 dpi' },
                    { value: 600, label: '600 dpi' },
                  ]}
                />
              </label>
              {qzError ? (
                <Alert
                  type="error"
                  showIcon
                  title="QZ Tray not found"
                  description="Install QZ Tray from qz.io on this computer and make sure it is running, then refresh the printers."
                />
              ) : null}
            </Flex>
          </Card>

          <Card size="small" title="Print">
            <Flex vertical gap={12}>
              <Typography.Text>
                Serials used: {printed} of {total} ({left} left)
              </Typography.Text>
              {locked ? null : (
                <>
                  <Flex gap={8}>
                    <label style={{ flex: 1 }}>
                      <Typography.Text type="secondary">Quantity (serials)</Typography.Text>
                      <InputNumber min={1} max={Math.max(1, Math.min(left, 500))} value={quantity} onChange={(v) => setQuantity(v ?? 1)} style={{ width: '100%' }} />
                    </label>
                    <label style={{ flex: 1 }}>
                      <Typography.Text type="secondary">Copies each</Typography.Text>
                      <InputNumber min={1} max={10} value={copies} onChange={(v) => setCopies(v ?? 1)} style={{ width: '100%' }} />
                    </label>
                  </Flex>
                  <Typography.Text type="secondary">
                    {nextSerial}
                    {quantity > 1 ? ` to ${lastSerial}` : ''}, {copies} cop{copies === 1 ? 'y' : 'ies'} each = {quantity * copies} labels
                  </Typography.Text>
                </>
              )}
              <label>
                <Typography.Text type="secondary">DRG (printed on the label)</Typography.Text>
                <Input value={drg} maxLength={60} onChange={(e) => setDrg(e.target.value)} />
              </label>
              {locked ? null : (
                <Button type="primary" size="large" icon={<PrinterOutlined />} loading={busy} disabled={!canPrint} onClick={printNew}>
                  Print {quantity * copies} label{quantity * copies === 1 ? '' : 's'}
                </Button>
              )}
            </Flex>
          </Card>

          <LabelUnlock tiId={tiId} locked={locked} printedSerials={printedSerials} request={request} busy={busy} canPrint={canPrint} onReprint={reprint} />
        </Flex>
      </Flex>
    </Flex>
  )
}
