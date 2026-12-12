'use client'

import { useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Alert, App, Button, Card, Empty, Flex, Input, InputNumber, Segmented, Select, Space, Switch, Tag, Typography } from 'antd'
import {
  ArrowLeftOutlined,
  BarcodeOutlined,
  BorderOutlined,
  CopyOutlined,
  DeleteOutlined,
  FontSizeOutlined,
  MinusOutlined,
  ReloadOutlined,
  SaveOutlined,
} from '@ant-design/icons'
import { saveLabelTemplateAction } from '@/app/actions/labels'
import { defaultElements, newId } from '@/lib/labels/defaults'
import { LABEL_FIELDS, type LabelElement, type LabelTemplate } from '@/lib/labels/types'
import { LabelCanvas } from './label-canvas'

type Props = {
  items: string[]
  itemCode: string | null
  tiId: number | null
  template: LabelTemplate | null
  values: Record<string, string> | null
  sourceNote: string | null
}

export function LabelDesigner({ items, itemCode, tiId, template, values, sourceNote }: Props) {
  const router = useRouter()
  const { message } = App.useApp()
  const [pending, startTransition] = useTransition()
  const [elements, setElements] = useState<LabelElement[]>(template?.elements ?? [])
  const [widthMm, setWidthMm] = useState(template?.widthMm ?? 100)
  const [heightMm, setHeightMm] = useState(template?.heightMm ?? 35)
  const [requiresLabel, setRequiresLabel] = useState(template?.requiresLabel ?? true)
  const [requiresBarcode, setRequiresBarcode] = useState(template?.requiresBarcode ?? false)
  const [barcodeValue, setBarcodeValue] = useState(template?.barcodeValue ?? '{{serial}}')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)
  const [preview, setPreview] = useState(true)
  const [dirty, setDirty] = useState(false)

  const selected = elements.find((e) => e.id === selectedId) ?? null
  const scale = 6 * zoom

  const patch = (id: string, change: Partial<LabelElement>) => {
    setElements((list) => list.map((e) => (e.id === id ? { ...e, ...change } : e)))
    setDirty(true)
  }
  const add = (el: Omit<LabelElement, 'id'>) => {
    const created = { ...el, id: newId() }
    setElements((list) => [...list, created])
    setSelectedId(created.id)
    setDirty(true)
  }
  const remove = () => {
    if (!selectedId) return
    setElements((list) => list.filter((e) => e.id !== selectedId))
    setSelectedId(null)
    setDirty(true)
  }
  const duplicate = () => {
    if (!selected) return
    add({ ...selected, x: selected.x + 2, y: selected.y + 2 })
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement).tagName
      if (!selectedId || tag === 'INPUT' || tag === 'TEXTAREA') return
      const step = event.shiftKey ? 2 : 0.5
      const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault()
        setElements((list) => list.filter((e) => e.id !== selectedId))
        setSelectedId(null)
        setDirty(true)
      } else if (moves[event.key]) {
        event.preventDefault()
        const [dx, dy] = moves[event.key]
        setElements((list) => list.map((e) => (e.id === selectedId ? { ...e, x: e.x + dx, y: e.y + dy } : e)))
        setDirty(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedId])

  const save = () =>
    startTransition(async () => {
      if (!itemCode) return
      const result = await saveLabelTemplateAction({
        itemCode,
        widthMm,
        heightMm,
        requiresLabel,
        requiresBarcode,
        barcodeValue,
        printerName: template?.printerName ?? null,
        elements,
      })
      if (!result.ok) {
        message.error(result.error)
        return
      }
      setDirty(false)
      message.success(`Template saved for ${itemCode} (rows-${String(result.rowCount).padStart(2, '0')}).`)
      router.refresh()
    })

  const resetLayout = () => {
    if (!template) return
    setElements(defaultElements(template.rowCount, widthMm, heightMm))
    setSelectedId(null)
    setDirty(true)
  }

  const chooseItem = (code: string) => router.push(`/label-designer?item=${encodeURIComponent(code)}${tiId ? `&ti=${tiId}` : ''}`)

  return (
    <Flex vertical style={{ height: '100vh', background: '#f5f5f5' }}>
      <Flex align="center" justify="space-between" gap={16} wrap style={{ padding: '10px 16px', background: '#fff', borderBottom: '1px solid #f0f0f0' }}>
        <Space size={12} wrap>
          <Link href={tiId ? `/ti/view/${tiId}` : '/'}>
            <Button icon={<ArrowLeftOutlined />}>Back</Button>
          </Link>
          <Typography.Title level={5} style={{ margin: 0 }}>
            Label designer
          </Typography.Title>
          <Select
            showSearch
            style={{ width: 220 }}
            placeholder="Select item code"
            value={itemCode ?? undefined}
            onChange={chooseItem}
            options={items.map((code) => ({ value: code, label: code }))}
            aria-label="Item code"
          />
          {template ? (
            <>
              <Tag color="blue">rows-{String(template.rowCount).padStart(2, '0')}</Tag>
              <Tag color={template.isDefault && !dirty ? 'orange' : 'green'}>{template.isDefault ? 'Starting layout, not saved yet' : 'Saved template'}</Tag>
            </>
          ) : null}
        </Space>
        <Space size={12} wrap>
          <Space size={4}>
            <Typography.Text type="secondary">Size (mm)</Typography.Text>
            <InputNumber min={10} max={300} value={widthMm} onChange={(v) => { setWidthMm(v ?? 100); setDirty(true) }} style={{ width: 72 }} aria-label="Label width in mm" />
            <span>×</span>
            <InputNumber min={10} max={300} value={heightMm} onChange={(v) => { setHeightMm(v ?? 35); setDirty(true) }} style={{ width: 72 }} aria-label="Label height in mm" />
          </Space>
          <Space size={4}>
            <Switch size="small" checked={requiresLabel} onChange={(v) => { setRequiresLabel(v); setDirty(true) }} aria-label="Requires label" />
            <Typography.Text>Label</Typography.Text>
          </Space>
          <Space size={4}>
            <Switch size="small" checked={requiresBarcode} onChange={(v) => { setRequiresBarcode(v); setDirty(true) }} aria-label="Requires barcode" />
            <Typography.Text>Barcode</Typography.Text>
          </Space>
          <Button type="primary" icon={<SaveOutlined />} loading={pending} disabled={!itemCode || !dirty && !template?.isDefault} onClick={save}>
            Save template
          </Button>
        </Space>
      </Flex>

      {!itemCode || !template || !values ? (
        <Flex flex={1} align="center" justify="center">
          <Empty description="Select an item code to load its label." />
        </Flex>
      ) : (
        <Flex flex={1} style={{ minHeight: 0 }}>
          <Flex vertical gap={8} style={{ width: 56, padding: 8, background: '#fff', borderRight: '1px solid #f0f0f0' }}>
            <Button aria-label="Add text" title="Add text" icon={<FontSizeOutlined />} onClick={() => add({ kind: 'text', x: 4, y: 4, w: 30, h: 4, text: 'Text', fontSize: 8, bold: true, align: 'left' })} />
            <Button aria-label="Add box" title="Add box (connection DRG)" icon={<BorderOutlined />} onClick={() => add({ kind: 'rect', x: 4, y: 4, w: 6, h: 6, stroke: 0.3 })} />
            <Button aria-label="Add line" title="Add line" icon={<MinusOutlined />} onClick={() => add({ kind: 'line', x: 4, y: 10, w: 20, h: 0, stroke: 0.3 })} />
            <Button aria-label="Add barcode" title="Add barcode" icon={<BarcodeOutlined />} onClick={() => { setRequiresBarcode(true); add({ kind: 'barcode', x: 4, y: 4, w: 30, h: 8 }) }} />
            <Button aria-label="Duplicate" title="Duplicate" icon={<CopyOutlined />} disabled={!selected} onClick={duplicate} />
            <Button aria-label="Delete" title="Delete" danger icon={<DeleteOutlined />} disabled={!selected} onClick={remove} />
          </Flex>

          <Flex vertical flex={1} style={{ minWidth: 0 }}>
            <Flex align="center" justify="space-between" style={{ padding: '8px 16px' }} wrap gap={8}>
              <Space>
                <Segmented
                  value={preview ? 'values' : 'fields'}
                  onChange={(v) => setPreview(v === 'values')}
                  options={[{ value: 'values', label: 'Preview data' }, { value: 'fields', label: 'Show fields' }]}
                />
                {sourceNote ? <Typography.Text type="secondary">{sourceNote}</Typography.Text> : null}
              </Space>
              <Space>
                <Typography.Text type="secondary">Zoom</Typography.Text>
                <Segmented value={zoom} onChange={(v) => setZoom(Number(v))} options={[{ value: 0.5, label: '50%' }, { value: 1, label: '100%' }, { value: 1.5, label: '150%' }, { value: 2, label: '200%' }]} />
              </Space>
            </Flex>
            <Flex flex={1} align="start" justify="center" style={{ overflow: 'auto', padding: 24 }}>
              <LabelCanvas
                elements={elements}
                widthMm={widthMm}
                heightMm={heightMm}
                scale={scale}
                selectedId={selectedId}
                values={values}
                preview={preview}
                barcodeValue={barcodeValue}
                showBarcode={requiresBarcode}
                onSelect={setSelectedId}
                onChange={patch}
              />
            </Flex>
          </Flex>

          <Flex vertical gap={12} style={{ width: 300, padding: 12, background: '#fff', borderLeft: '1px solid #f0f0f0', overflow: 'auto' }}>
            <Card size="small" title="Element">
              {selected ? (
                <Flex vertical gap={10}>
                  {selected.kind === 'text' ? (
                    <>
                      <Input.TextArea rows={2} value={selected.text} onChange={(e) => patch(selected.id, { text: e.target.value })} aria-label="Text" />
                      <Select
                        placeholder="Insert database field"
                        value={null}
                        showSearch
                        optionFilterProp="label"
                        onChange={(key: string) => patch(selected.id, { text: `${selected.text ?? ''}{{${key}}}` })}
                        options={LABEL_FIELDS.map((f) => ({ value: f.key, label: f.label }))}
                      />
                      <Flex gap={8} align="center">
                        <InputNumber min={2} max={72} step={0.5} addonBefore="pt" value={selected.fontSize} onChange={(v) => patch(selected.id, { fontSize: v ?? 8 })} style={{ flex: 1 }} aria-label="Font size" />
                        <Switch checkedChildren="B" unCheckedChildren="B" checked={!!selected.bold} onChange={(v) => patch(selected.id, { bold: v })} aria-label="Bold" />
                      </Flex>
                      <Segmented block value={selected.align ?? 'left'} onChange={(v) => patch(selected.id, { align: v as LabelElement['align'] })} options={['left', 'center', 'right']} />
                    </>
                  ) : null}
                  {selected.kind === 'barcode' ? (
                    <Input value={barcodeValue} onChange={(e) => { setBarcodeValue(e.target.value); setDirty(true) }} addonBefore="Value" aria-label="Barcode value" />
                  ) : null}
                  <Flex gap={8}>
                    <InputNumber addonBefore="X" step={0.5} value={selected.x} onChange={(v) => patch(selected.id, { x: v ?? 0 })} style={{ width: '50%' }} />
                    <InputNumber addonBefore="Y" step={0.5} value={selected.y} onChange={(v) => patch(selected.id, { y: v ?? 0 })} style={{ width: '50%' }} />
                  </Flex>
                  <Flex gap={8}>
                    <InputNumber addonBefore="W" min={0.5} step={0.5} value={selected.w} onChange={(v) => patch(selected.id, { w: v ?? 1 })} style={{ width: '50%' }} />
                    <InputNumber addonBefore="H" min={0} step={0.5} value={selected.h} disabled={selected.kind === 'line'} onChange={(v) => patch(selected.id, { h: v ?? 1 })} style={{ width: '50%' }} />
                  </Flex>
                  {selected.kind === 'rect' || selected.kind === 'line' ? (
                    <InputNumber addonBefore="Border mm" min={0.1} max={5} step={0.1} value={selected.stroke ?? 0.3} onChange={(v) => patch(selected.id, { stroke: v ?? 0.3 })} />
                  ) : null}
                </Flex>
              ) : (
                <Typography.Text type="secondary">Click an element on the label to edit it. Drag to move, use the corner to resize, arrow keys to nudge.</Typography.Text>
              )}
            </Card>
            <Alert
              type="info"
              showIcon
              message="Fields in curly brackets, like {{serial}}, are filled from the database when printing."
            />
            <Button icon={<ReloadOutlined />} onClick={resetLayout}>
              Reset to starting layout
            </Button>
          </Flex>
        </Flex>
      )}
    </Flex>
  )
}
