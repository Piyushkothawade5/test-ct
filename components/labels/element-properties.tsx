'use client'

import { Button, Flex, Input, InputNumber, Segmented, Select, Switch, Typography } from 'antd'
import { BARCODE_KINDS, LABEL_FIELDS, LINEAR_SYMBOLOGIES, type LabelElement } from '@/lib/labels/types'
import { kindInfo } from './element-catalog'

type Props = {
  element: LabelElement
  fallbackBarcode: string
  onChange: (patch: Partial<LabelElement>) => void
  onReplaceImage: () => void
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Flex align="center" justify="space-between" gap={8}>
      <Typography.Text type="secondary" style={{ fontSize: 13 }}>
        {label}
      </Typography.Text>
      {children}
    </Flex>
  )
}

function FieldPicker({ onPick }: { onPick: (key: string) => void }) {
  return (
    <Select
      size="small"
      placeholder="Insert database field"
      value={null}
      showSearch
      optionFilterProp="label"
      onChange={(key: string) => onPick(key)}
      options={LABEL_FIELDS.map((f) => ({ value: f.key, label: f.label }))}
      aria-label="Insert database field"
    />
  )
}

export function ElementProperties({ element: el, fallbackBarcode, onChange, onReplaceImage }: Props) {
  const isText = el.kind === 'text' || el.kind === 'textblock'
  const isBarcode = BARCODE_KINDS.includes(el.kind)
  const hasStroke = ['rect', 'ellipse', 'triangle', 'line', 'diagonal'].includes(el.kind)
  const canFill = ['rect', 'ellipse', 'triangle'].includes(el.kind)
  const num = (v: number | null, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

  return (
    <Flex vertical gap={12}>
      <Flex align="center" gap={8}>
        {kindInfo(el.kind).icon}
        <Typography.Text strong>{kindInfo(el.kind).label}</Typography.Text>
      </Flex>

      {isText ? (
        <Flex vertical gap={8}>
          <Input.TextArea rows={el.kind === 'textblock' ? 4 : 2} value={el.text} onChange={(e) => onChange({ text: e.target.value })} aria-label="Text" />
          <FieldPicker onPick={(key) => onChange({ text: `${el.text ?? ''}{{${key}}}` })} />
          <Flex gap={8} align="center">
            <InputNumber size="small" min={2} max={72} step={0.5} prefix="pt" value={el.fontSize} onChange={(v) => onChange({ fontSize: num(v, 8) })} style={{ flex: 1 }} aria-label="Font size" />
            <Switch checkedChildren="Bold" unCheckedChildren="Bold" checked={!!el.bold} onChange={(v) => onChange({ bold: v })} aria-label="Bold" />
          </Flex>
          {el.kind === 'text' ? (
  <Flex gap={8} align="center">
  <Switch size="small" checked={!!el.fit} onChange={(v) => onChange({ fit: v })} aria-label="Shrink to fit box width" />
  <span>Shrink to fit box width</span>
  </Flex>
  ) : null}
  <Segmented size="small" block value={el.align ?? 'left'} onChange={(v) => onChange({ align: v as LabelElement['align'] })} options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }]} />
        </Flex>
      ) : null}

      {isBarcode ? (
        <Flex vertical gap={8}>
          {el.kind === 'barcode' ? (
            <Select size="small" value={el.symbology ?? 'code128'} onChange={(v) => onChange({ symbology: v })} options={LINEAR_SYMBOLOGIES.map((s) => ({ value: s.value, label: s.label }))} aria-label="Symbology" />
          ) : null}
          <Input size="small" value={el.data ?? fallbackBarcode} onChange={(e) => onChange({ data: e.target.value })} prefix="Data" aria-label="Barcode data" />
          <FieldPicker onPick={(key) => onChange({ data: `${el.data ?? ''}{{${key}}}` })} />
          {el.kind === 'barcode' ? (
            <>
              <Row label="Show text">
                <Switch size="small" checked={el.showText !== false} onChange={(v) => onChange({ showText: v })} aria-label="Show human readable text" />
              </Row>
              <Row label="Text above">
                <Switch size="small" checked={!!el.textAbove} disabled={el.showText === false} onChange={(v) => onChange({ textAbove: v })} aria-label="Text above barcode" />
              </Row>
            </>
          ) : null}
        </Flex>
      ) : null}

      {el.kind === 'image' ? <Button size="small" onClick={onReplaceImage}>{el.src ? 'Replace image' : 'Choose image'}</Button> : null}

      {el.kind === 'diagonal' ? (
        <Segmented size="small" block value={el.direction ?? 'down'} onChange={(v) => onChange({ direction: v as 'down' | 'up' })} options={[{ value: 'down', label: 'Down' }, { value: 'up', label: 'Up' }]} />
      ) : null}

      {hasStroke ? (
        <InputNumber size="small" prefix="Border mm" min={0.1} max={5} step={0.1} value={el.stroke ?? 0.3} onChange={(v) => onChange({ stroke: num(v, 0.3) })} disabled={!!el.filled} style={{ width: '100%' }} aria-label="Border thickness" />
      ) : null}
      {canFill ? (
        <Row label="Filled">
          <Switch size="small" checked={!!el.filled} onChange={(v) => onChange({ filled: v })} aria-label="Filled" />
        </Row>
      ) : null}
      {el.kind === 'rect' ? (
        <InputNumber size="small" prefix="Rounding mm" min={0} max={50} step={0.5} value={el.radius ?? 0} onChange={(v) => onChange({ radius: num(v, 0) })} style={{ width: '100%' }} aria-label="Corner rounding" />
      ) : null}

      <Typography.Text type="secondary" style={{ fontSize: 12, marginTop: 4 }}>
        Position and size (mm)
      </Typography.Text>
      <Flex gap={8}>
        <InputNumber size="small" prefix="X" step={0.5} value={el.x} onChange={(v) => onChange({ x: num(v, 0) })} style={{ width: '50%' }} aria-label="X" />
        <InputNumber size="small" prefix="Y" step={0.5} value={el.y} onChange={(v) => onChange({ y: num(v, 0) })} style={{ width: '50%' }} aria-label="Y" />
      </Flex>
      <Flex gap={8}>
        <InputNumber size="small" prefix="W" min={0.5} step={0.5} value={el.w} onChange={(v) => onChange({ w: num(v, 1) })} style={{ width: '50%' }} aria-label="Width" />
        <InputNumber size="small" prefix="H" min={0} step={0.5} value={el.h} disabled={el.kind === 'line'} onChange={(v) => onChange({ h: num(v, 1) })} style={{ width: '50%' }} aria-label="Height" />
      </Flex>

      <Typography.Text type="secondary" style={{ fontSize: 12, marginTop: 4 }}>
        Rotation
      </Typography.Text>
      <Segmented
        size="small"
        block
        value={el.rotation ?? 0}
        onChange={(v) => onChange({ rotation: Number(v) as LabelElement['rotation'] })}
        options={[0, 90, 180, 270].map((r) => ({ value: r, label: `${r}°` }))}
      />
      {el.kind !== 'image' ? (
        <Row label="Reverse (white on black)">
          <Switch size="small" checked={!!el.reverse} onChange={(v) => onChange({ reverse: v })} aria-label="Reverse print" />
        </Row>
      ) : null}
    </Flex>
  )
}
