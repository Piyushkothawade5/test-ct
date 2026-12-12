'use client'

import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import { Button, Col, Empty, Form, Input, InputNumber, Row, Select, Typography, type FormInstance } from 'antd'
import { coreSummary } from '@/lib/items/format'
import type { CoreElement } from '@/lib/items/types'

type Props = {
  slot: number
  materials: string[]
  disabled?: boolean
}

const mm = { addonAfter: 'mm' } as const
const dimRules = [{ required: true, message: 'Required' }]

function DimField({ name, label }: { name: (string | number)[]; label: string }) {
  return (
    <Col xs={12} md={8} lg={4}>
      <Form.Item name={name} label={label} rules={dimRules}>
        <InputNumber min={0.001} max={10000} step={0.1} className="w-full" {...mm} />
      </Form.Item>
    </Col>
  )
}

function CoreElementFields({ slot, index, materials, onRemove, disabled }: Props & { index: number; onRemove: () => void }) {
  const form = Form.useFormInstance()
  const shape = Form.useWatch(['cores', slot, 'elements', index, 'shape'], form) as CoreElement['shape'] | undefined

  return (
    <div className="flex flex-col gap-2 rounded-md border border-gray-4 bg-gray-1 p-3">
      <div className="flex items-center justify-between">
        <Typography.Text strong>{`Element ${index + 1}`}</Typography.Text>
        {!disabled && (
          <Button
            type="text"
            danger
            size="small"
            icon={<DeleteOutlined />}
            onClick={onRemove}
            aria-label={`Remove element ${index + 1} from Core ${slot + 1}`}
          />
        )}
      </div>
      <Row gutter={12}>
        <Col xs={12} md={8} lg={6}>
          <Form.Item name={[index, 'shape']} label="Shape" rules={[{ required: true, message: 'Required' }]}>
            <Select
              options={[
                { value: 'circular', label: 'Circular' },
                { value: 'rectangular', label: 'Rectangular' },
              ]}
            />
          </Form.Item>
        </Col>
        <Col xs={12} md={8} lg={6}>
          <Form.Item name={[index, 'material']} label="Material" rules={[{ required: true, message: 'Required' }]}>
            <Select
              showSearch
              placeholder="Select material"
              options={materials.map((m) => ({ value: m, label: m }))}
              notFoundContent="No materials in reference table"
            />
          </Form.Item>
        </Col>
        <Col xs={24} lg={12}>
          <Form.Item name={[index, 'notes']} label="Notes">
            <Input maxLength={300} placeholder="Optional" />
          </Form.Item>
        </Col>
      </Row>
      {shape === 'circular' && (
        <Row gutter={12}>
          <DimField name={[index, 'innerDiameter']} label="ID" />
          <DimField name={[index, 'outerDiameter']} label="OD" />
          <DimField name={[index, 'height']} label="Height" />
        </Row>
      )}
      {shape === 'rectangular' && (
        <Row gutter={12}>
          <DimField name={[index, 'innerWidth']} label="Inner width" />
          <DimField name={[index, 'innerHeight']} label="Inner height" />
          <DimField name={[index, 'outerWidth']} label="Outer width" />
          <DimField name={[index, 'outerHeight']} label="Outer height" />
          <DimField name={[index, 'stackHeight']} label="Stack height" />
        </Row>
      )}
    </div>
  )
}

function SlotSummary({ slot, form }: { slot: number; form: FormInstance }) {
  const elements = (Form.useWatch(['cores', slot, 'elements'], form) ?? []) as Partial<CoreElement>[]
  const complete = elements.filter((e): e is CoreElement =>
    e?.shape === 'circular'
      ? Boolean(e.material && e.innerDiameter && e.outerDiameter && e.height)
      : e?.shape === 'rectangular'
        ? Boolean(e.material && e.innerWidth && e.innerHeight && e.outerWidth && e.outerHeight && e.stackHeight)
        : false,
  )
  const summary = coreSummary({ elements: complete })
  return (
    <Typography.Text type="secondary" className="text-sm">
      {summary ? `Summary: ${summary}` : 'Summary appears once an element is complete.'}
    </Typography.Text>
  )
}

export function CoreSlotFields({ slot, materials, disabled }: Props) {
  const form = Form.useFormInstance()
  return (
    <section aria-labelledby={`core-${slot}-title`} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Typography.Title level={5} id={`core-${slot}-title`} className="!m-0">
          {`Core ${slot + 1}`}
        </Typography.Title>
        <SlotSummary slot={slot} form={form} />
      </div>
      <Form.List name={[slot, 'elements']}>
        {(fields, { add, remove }) => (
          <div className="flex flex-col gap-3">
            {fields.length === 0 && (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No core elements" className="!my-2" />
            )}
            {fields.map((field) => (
              <CoreElementFields
                key={field.key}
                slot={slot}
                index={field.name}
                materials={materials}
                disabled={disabled}
                onRemove={() => remove(field.name)}
              />
            ))}
            {!disabled && fields.length < 10 && (
              <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({ shape: 'circular' })} block>
                {`Add element to Core ${slot + 1}`}
              </Button>
            )}
          </div>
        )}
      </Form.List>
    </section>
  )
}
