'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { Alert, App, Button, Card, Flex, Input, InputNumber, Select, Space, Tag, Typography } from 'antd'
import { ArrowLeftOutlined, PrinterOutlined, ReloadOutlined } from '@ant-design/icons'
import { completeLabelPrintAction, prepareLabelPrintAction } from '@/app/actions/label-print'
import type { LabelTemplate } from '@/lib/labels/types'
import { LabelCanvas } from './label-canvas'

const AGENT = 'http://127.0.0.1:9100'
const PRINTER_KEY = 'label-printer'

type Props = {
  tiId: number
  tiNumber: string
  itemCode: string
  template: LabelTemplate
  values: Record<string, string>
  nextSerial: string
  printed: number
  total: number
}

async function fetchPrinters(): Promise<string[]> {
  const response = await fetch(`${AGENT}/printers`)
  if (!response.ok) throw new Error('Print agent error')
  const data = (await response.json()) as { printers: string[] }
  return data.printers
}

export function LabelPrint({ tiId, tiNumber, itemCode, template, values, nextSerial, printed, total }: Props) {
  const router = useRouter()
  const { message } = App.useApp()
  const left = Math.max(0, total - printed)
  const [quantity, setQuantity] = useState(Math.min(left, 1) || 1)
  const [drg, setDrg] = useState('')
  const [printer, setPrinter] = useState<string | undefined>(() =>
    typeof window === 'undefined' ? undefined : (window.localStorage.getItem(PRINTER_KEY) ?? template.printerName ?? undefined),
  )
  const [busy, setBusy] = useState(false)

  const { data: printers, error: agentError, isLoading, mutate } = useSWR('print-agent-printers', fetchPrinters, { shouldRetryOnError: false, revalidateOnFocus: false })

  const choosePrinter = (name: string) => {
    setPrinter(name)
    window.localStorage.setItem(PRINTER_KEY, name)
  }

  const print = useCallback(async () => {
    if (!printer) return
    setBusy(true)
    const prepared = await prepareLabelPrintAction({ tiId, quantity, drg, printerName: printer })
    if (!prepared.ok) {
      message.error(prepared.error)
      setBusy(false)
      return
    }
    try {
      const response = await fetch(`${AGENT}/print`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ printer, pdfBase64: prepared.pdfBase64, title: `${tiNumber} ${prepared.serials[0]}` }),
      })
      const result = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!response.ok || !result.ok) throw new Error(result.error ?? 'The printer did not accept the job.')
      await completeLabelPrintAction(prepared.printId, true)
      message.success(`Sent ${prepared.serials.length} label(s) to ${printer}: ${prepared.serials[0]}${prepared.serials.length > 1 ? ` to ${prepared.serials.at(-1)}` : ''}.`)
    } catch (error) {
      await completeLabelPrintAction(prepared.printId, false, error instanceof Error ? error.message : 'Printing failed')
      message.error(error instanceof Error && error.message !== 'Failed to fetch' ? error.message : 'Could not reach the print agent on this computer.')
    }
    setBusy(false)
    router.refresh()
  }, [printer, tiId, quantity, drg, tiNumber, message, router])

  const scale = 5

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
        </Space>
        <Link href={`/label-designer?item=${encodeURIComponent(itemCode)}&ti=${tiId}`}>
          <Button>Edit template</Button>
        </Link>
      </Flex>

      <Flex gap={16} wrap style={{ padding: 16 }} align="start">
        <Flex vertical gap={16} style={{ flex: '1 1 360px', minWidth: 0 }}>
          {template.isDefault ? (
            <Alert type="warning" showIcon message="No saved template for this item yet. Open the label designer and save one before printing." />
          ) : null}
          {!template.requiresLabel ? <Alert type="info" showIcon message="This item is marked as not needing a label." /> : null}
          <Card size="small" title={`Next label: ${nextSerial}`}>
            <Flex style={{ overflow: 'auto', padding: 8 }}>
              <LabelCanvas
                elements={template.elements}
                widthMm={template.widthMm}
                heightMm={template.heightMm}
                scale={scale}
                selectedId={null}
                values={{ ...values, drg }}
                preview
                barcodeValue={template.barcodeValue.replace(/\{\{\s*serial\s*\}\}/g, nextSerial)}
                showBarcode={template.requiresBarcode}
                onSelect={() => {}}
                onChange={() => {}}
              />
            </Flex>
            <Typography.Text type="secondary">
              {template.widthMm} × {template.heightMm} mm
            </Typography.Text>
          </Card>
        </Flex>

        <Flex vertical gap={16} style={{ flex: '0 1 340px', minWidth: 280 }}>
          <Card size="small" title="Print">
            <Flex vertical gap={12}>
              <Typography.Text>
                Serials used: {printed} of {total} ({left} left)
              </Typography.Text>
              <label>
                <Typography.Text type="secondary">Quantity</Typography.Text>
                <InputNumber min={1} max={Math.max(1, Math.min(left, 500))} value={quantity} onChange={(v) => setQuantity(v ?? 1)} style={{ width: '100%' }} />
              </label>
              <label>
                <Typography.Text type="secondary">DRG (printed on the label)</Typography.Text>
                <Input value={drg} maxLength={60} onChange={(e) => setDrg(e.target.value)} />
              </label>
              <Flex vertical gap={4}>
                <Typography.Text type="secondary">Printer</Typography.Text>
                <Flex gap={8}>
                  <Select
                    style={{ flex: 1 }}
                    placeholder={isLoading ? 'Looking for printers' : 'Select printer'}
                    value={printer}
                    onChange={choosePrinter}
                    options={(printers ?? []).map((p) => ({ value: p, label: p }))}
                    aria-label="Printer"
                  />
                  <Button icon={<ReloadOutlined />} aria-label="Refresh printers" onClick={() => mutate()} />
                </Flex>
              </Flex>
              {agentError ? (
                <Alert
                  type="error"
                  showIcon
                  message="Print agent not found"
                  description="Start the print agent on this computer (print-agent folder, node agent.mjs), then refresh the printers."
                />
              ) : null}
              <Button
                type="primary"
                size="large"
                icon={<PrinterOutlined />}
                loading={busy}
                disabled={!printer || template.isDefault || !template.requiresLabel || left < 1 || !!agentError}
                onClick={print}
              >
                Print {quantity} label{quantity === 1 ? '' : 's'}
              </Button>
            </Flex>
          </Card>
        </Flex>
      </Flex>
    </Flex>
  )
}
