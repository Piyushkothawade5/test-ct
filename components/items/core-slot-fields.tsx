'use client'

import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import { AutoComplete, Button, Col, Divider, Empty, Form, Input, InputNumber, Row, Select, Typography, type FormInstance } from 'antd'
import { coreSummary, coreTotalTurns } from '@/lib/items/format'
import { WINDING_SEGMENTS, type CoreElement, type ReferenceOptions } from '@/lib/items/types'
import { WindingSegmentFields } from './winding-fields'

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

const ACCURACY_CLASSES = ['0.1', '0.2', '0.2S', '0.5', '0.5S', '1', '3', '5', '5P10', '5P20', '10P10', 'PS', 'PX']

function GroupTitle({ children }: { children: string }) {
  return (
    <Typography.Text strong className="text-xs uppercase tracking-wide text-gray-8">
      {children}
    </Typography.Text>
  )
}

function TotalTurns({ slot }: { slot: number }) {
  const form = Form.useFormInstance()
  const windings = (Form.useWatch(['cores', slot, 'windings'], form) ?? []) as { turns?: number | null }[]
  return (
    <Form.Item label="Sec. total turns" extra="Sum of the segment turns below">
      <InputNumber value={coreTotalTurns(windings)} readOnly className="w-full" placeholder="—" aria-readonly />
    </Form.Item>
  )
}

/** Every particular of one CT core: performance, core build, secondary winding and finishing. */
export function CoreSlotFields({ slot, materials, swgGauges, disabled }: Props & { swgGauges: ReferenceOptions['swgGauges'] }) {
  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-2" aria-label={`Core ${slot + 1} performance`}>
        <GroupTitle>Performance</GroupTitle>
        <Row gutter={16}>
          <Col xs={24} md={12} lg={6}>
            <Form.Item name={[slot, 'ratio']} label="Ratio">
              <Input maxLength={60} placeholder="e.g. 200/1" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} lg={6}>
            <Form.Item name={[slot, 'burdenVa']} label="Burden">
              <InputNumber min={0.01} max={10000} addonAfter="VA" className="w-full" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} lg={6}>
            <Form.Item name={[slot, 'accuracyClass']} label="Accuracy class">
              <AutoComplete options={ACCURACY_CLASSES.map((value) => ({ value }))} filterOption maxLength={20} placeholder="e.g. 5P20" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} lg={6}>
            <Form.Item name={[slot, 'isf']} label="ISF">
              <Input maxLength={20} placeholder="e.g. < 5" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} lg={8}>
            <Form.Item name={[slot, 'kneePointVoltage']} label="Min. knee pt. voltage">
              <InputNumber min={0.01} max={100000} addonAfter="V" className="w-full" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} lg={8}>
            <Form.Item name={[slot, 'maxRct']} label="Max. Rct @ 75°C">
              <InputNumber min={0.001} max={100000} addonAfter="Ω" className="w-full" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} lg={8}>
            <Form.Item name={[slot, 'maxExcitationCurrent']} label="Max. exc. current">
              <Input maxLength={60} placeholder="e.g. 30 mA @ Vk/2" />
            </Form.Item>
          </Col>
        </Row>
      </section>

      <Divider className="!my-0" />

      <section className="flex flex-col gap-2" aria-label={`Core ${slot + 1} build`}>
        <GroupTitle>Core dimensions (bare) and material</GroupTitle>
        <CoreElementList slot={slot} materials={materials} disabled={disabled} />
        <Row gutter={16} className="mt-2">
          <Col xs={24} md={12} lg={6}>
            <Form.Item name={[slot, 'coreWeightKg']} label="Core weight">
              <InputNumber min={0.001} max={10000} addonAfter="kg" className="w-full" />
            </Form.Item>
          </Col>
        </Row>
      </section>

      <Divider className="!my-0" />

      <section className="flex flex-col gap-2" aria-label={`Core ${slot + 1} secondary winding`}>
        <GroupTitle>Secondary winding</GroupTitle>
        <Row gutter={16}>
          <Col xs={24} md={8}>
            <TotalTurns slot={slot} />
          </Col>
          <Col xs={24} md={8}>
            <Form.Item name={[slot, 'secTerminalMarking']} label="Sec. terminal marking">
              <Input maxLength={60} placeholder="e.g. 1S1-1S2" />
            </Form.Item>
          </Col>
          <Col xs={24} md={8}>
            <Form.Item name={[slot, 'secCopperWeightKg']} label="Sec. copper weight">
              <InputNumber min={0.001} max={10000} addonAfter="kg" className="w-full" />
            </Form.Item>
          </Col>
        </Row>
        <Form.List name={[slot, 'windings']}>
          {(fields) => (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {fields.map((field) => (
                <WindingSegmentFields
                  key={field.key}
                  index={field.name}
                  segment={WINDING_SEGMENTS[field.name]}
                  swgGauges={swgGauges}
                  basePath={['cores', slot, 'windings']}
                />
              ))}
            </div>
          )}
        </Form.List>
      </section>

      <Divider className="!my-0" />

      <section className="flex flex-col gap-2" aria-label={`Core ${slot + 1} finishing`}>
        <GroupTitle>Finishing and wiring</GroupTitle>
        <Row gutter={16}>
          <Col xs={24} md={12} lg={6}>
            <Form.Item name={[slot, 'finishedCoreDim']} label="Finished core dim.">
              <Input maxLength={120} placeholder="e.g. 60 × 110 × 30 mm" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} lg={6}>
            <Form.Item name={[slot, 'secConnection']} label="Sec. connection">
              <Input maxLength={120} />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} lg={6}>
            <Form.Item name={[slot, 'wireLengthMm']} label="Wire length">
              <InputNumber min={1} max={100000} precision={0} addonAfter="mm" className="w-full" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} lg={6}>
            <Form.Item name={[slot, 'wireColour']} label="Wire colour">
              <Input maxLength={60} />
            </Form.Item>
          </Col>
        </Row>
      </section>
    </div>
  )
}

function CoreElementList({ slot, materials, disabled }: Props) {
  const form = Form.useFormInstance()
  return (
    <div className="flex flex-col gap-3">
      <SlotSummary slot={slot} form={form} />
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
    </div>
  )
}
