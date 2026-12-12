'use client'

import { useState, type ReactNode } from 'react'
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons'
import { AutoComplete, Button, Col, Empty, Form, Input, InputNumber, Modal, Row, Select, Space, Typography } from 'antd'
import { coreSummary, coreTotalTurns } from '@/lib/items/format'
import { CORE_SLOT_COUNT, WINDING_SEGMENTS, type CoreElement, type ReferenceOptions } from '@/lib/items/types'

const SLOTS = Array.from({ length: CORE_SLOT_COUNT }, (_, i) => i)
const ACCURACY_CLASSES = ['0.1', '0.2', '0.2S', '0.5', '0.5S', '1', '3', '5', '5P10', '5P20', '10P10', 'PS', 'PX']
const cellItem = '!mb-0'
const corePath = (slot: number, ...rest: (string | number)[]) => ['cores', slot, ...rest]

type CellRenderer = (slot: number) => ReactNode
type Row = { label: string; cell: CellRenderer } | { separator: true }

/* ---------- Core dimensions (bare): element editor in a modal ---------- */

const dimRules = [{ required: true, message: 'Required' }]

function DimField({ name, label }: { name: (string | number)[]; label: string }) {
  return (
    <Col xs={12} md={8}>
      <Form.Item name={name} label={label} rules={dimRules}>
        <InputNumber min={0.001} max={10000} step={0.1} addonAfter="mm" className="w-full" />
      </Form.Item>
    </Col>
  )
}

function CoreElementFields({ slot, index, materials, onRemove }: { slot: number; index: number; materials: string[]; onRemove: () => void }) {
  const form = Form.useFormInstance()
  const shape = Form.useWatch(corePath(slot, 'elements', index, 'shape'), form) as CoreElement['shape'] | undefined
  return (
    <div className="flex flex-col gap-2 rounded-md border border-gray-4 bg-gray-1 p-3">
      <div className="flex items-center justify-between">
        <Typography.Text strong>{`Element ${index + 1}`}</Typography.Text>
        <Button type="text" danger size="small" icon={<DeleteOutlined />} onClick={onRemove} aria-label={`Remove element ${index + 1}`} />
      </div>
      <Row gutter={12}>
        <Col xs={12}>
          <Form.Item name={[index, 'shape']} label="Shape" rules={[{ required: true, message: 'Required' }]}>
            <Select
              options={[
                { value: 'circular', label: 'Circular' },
                { value: 'rectangular', label: 'Rectangular' },
              ]}
            />
          </Form.Item>
        </Col>
        <Col xs={12}>
          <Form.Item name={[index, 'material']} label="Core material" rules={[{ required: true, message: 'Required' }]}>
            <Select
              showSearch
              placeholder="Select material"
              options={materials.map((m) => ({ value: m, label: m }))}
              notFoundContent="No materials in reference table"
            />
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
      <Form.Item name={[index, 'notes']} label="Notes" className="!mb-0">
        <Input maxLength={300} placeholder="Optional" />
      </Form.Item>
    </div>
  )
}

function completeElements(elements: Partial<CoreElement>[]) {
  return elements.filter((e): e is CoreElement =>
    e?.shape === 'circular'
      ? Boolean(e.material && e.innerDiameter && e.outerDiameter && e.height)
      : e?.shape === 'rectangular'
        ? Boolean(e.material && e.innerWidth && e.innerHeight && e.outerWidth && e.outerHeight && e.stackHeight)
        : false,
  )
}

function useElements(slot: number) {
  const form = Form.useFormInstance()
  return (Form.useWatch(corePath(slot, 'elements'), form) ?? []) as Partial<CoreElement>[]
}

function DimensionsCell({ slot, materials }: { slot: number; materials: string[] }) {
  const [open, setOpen] = useState(false)
  const elements = useElements(slot)
  const summary = coreSummary({ elements: completeElements(elements) })
  return (
    <div className="flex items-center justify-between gap-2">
      <Typography.Text className="min-w-0 text-sm" type={summary ? undefined : 'secondary'}>
        {summary || (elements.length ? 'Incomplete' : '—')}
      </Typography.Text>
      <Button size="small" icon={<EditOutlined />} onClick={() => setOpen(true)} aria-label={`Edit Core ${slot + 1} dimensions`} />
      <Modal
        title={`Core ${slot + 1} — dimensions (bare) and material`}
        open={open}
        onCancel={() => setOpen(false)}
        footer={<Button type="primary" onClick={() => setOpen(false)}>Done</Button>}
        forceRender
        width={640}
      >
        <Form.List name={corePath(slot, 'elements')}>
          {(fields, { add, remove }) => (
            <div className="flex flex-col gap-3">
              {fields.length === 0 && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No core elements" className="!my-2" />}
              {fields.map((field) => (
                <CoreElementFields key={field.key} slot={slot} index={field.name} materials={materials} onRemove={() => remove(field.name)} />
              ))}
              {fields.length < 10 && (
                <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({ shape: 'circular' })} block>
                  Add element
                </Button>
              )}
            </div>
          )}
        </Form.List>
      </Modal>
    </div>
  )
}

function MaterialCell({ slot }: { slot: number }) {
  const materials = [...new Set(useElements(slot).map((e) => e?.material).filter(Boolean))]
  return (
    <Typography.Text className="text-sm" type={materials.length ? undefined : 'secondary'}>
      {materials.length ? materials.join(', ') : '—'}
    </Typography.Text>
  )
}

/* ---------- Secondary winding cells ---------- */

function TotalTurnsCell({ slot }: { slot: number }) {
  const form = Form.useFormInstance()
  const windings = (Form.useWatch(corePath(slot, 'windings'), form) ?? []) as { turns?: number | null }[]
  return (
    <InputNumber value={coreTotalTurns(windings)} readOnly className="w-full" placeholder="Auto" aria-label={`Core ${slot + 1} sec. total turns`} aria-readonly />
  )
}

function TurnsCell({ slot, index }: { slot: number; index: number }) {
  const form = Form.useFormInstance()
  const conductorsPath = corePath(slot, 'windings', index, 'conductors')
  return (
    <>
      <Form.Item name={corePath(slot, 'windings', index, 'segment')} hidden>
        <input />
      </Form.Item>
      <Form.Item
        name={corePath(slot, 'windings', index, 'turns')}
        className={cellItem}
        dependencies={[conductorsPath]}
        rules={[
          {
            validator: async (_, value) => {
              const conductors = form.getFieldValue(conductorsPath) ?? []
              if (conductors.length && (value === null || value === undefined)) throw new Error('Enter turns')
            },
          },
        ]}
      >
        <InputNumber min={1} max={100000} precision={0} className="w-full" aria-label={`Core ${slot + 1} sec. turns (${WINDING_SEGMENTS[index]})`} />
      </Form.Item>
    </>
  )
}

function ConductorCell({ slot, index, swgGauges }: { slot: number; index: number; swgGauges: ReferenceOptions['swgGauges'] }) {
  const form = Form.useFormInstance()
  const segment = WINDING_SEGMENTS[index]
  const swgOptions = swgGauges.map((g) => ({ value: g.gauge, label: `${g.gauge} SWG (${Number(g.diameterMm)} mm)` }))
  return (
    <Form.List
      name={corePath(slot, 'windings', index, 'conductors')}
      rules={[
        {
          validator: async (_, conductors) => {
            const turns = form.getFieldValue(corePath(slot, 'windings', index, 'turns'))
            if (turns && !conductors?.length) throw new Error('Add a conductor')
          },
        },
      ]}
    >
      {(fields, { add, remove }, { errors }) => (
        <div className="flex flex-col gap-1">
          {fields.map((field, i) => (
            <Space.Compact key={field.key} className="w-full">
              <Form.Item name={[field.name, 'swg']} rules={[{ required: true, message: 'SWG' }]} className="!mb-0 min-w-0 flex-1">
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder="SWG"
                  options={swgOptions}
                  popupMatchSelectWidth={false}
                  aria-label={`Core ${slot + 1} ${segment} conductor ${i + 1} SWG`}
                />
              </Form.Item>
              <Form.Item name={[field.name, 'quantity']} rules={[{ required: true, message: 'Qty' }]} className="!mb-0 w-16">
                <InputNumber min={1} max={100} precision={0} className="w-full" aria-label={`Core ${slot + 1} ${segment} conductor ${i + 1} quantity`} />
              </Form.Item>
              <Button icon={<DeleteOutlined />} onClick={() => remove(field.name)} aria-label={`Remove ${segment} conductor ${i + 1} from Core ${slot + 1}`} />
            </Space.Compact>
          ))}
          <Form.ErrorList errors={errors} />
          {fields.length < 10 && (
            <Button type="link" size="small" icon={<PlusOutlined />} onClick={() => add({ quantity: 1 })} className="self-start !px-0">
              Add conductor
            </Button>
          )}
        </div>
      )}
    </Form.List>
  )
}

/* ---------- Table ---------- */

const text = (field: string, maxLength: number, placeholder?: string): CellRenderer =>
  function TextCell(slot) {
    return (
      <Form.Item name={corePath(slot, field)} className={cellItem}>
        <Input maxLength={maxLength} placeholder={placeholder} aria-label={`Core ${slot + 1} ${field}`} />
      </Form.Item>
    )
  }

const num = (field: string, label: string, opts: { max: number; unit?: string; min?: number; precision?: number }): CellRenderer =>
  function NumCell(slot) {
    return (
      <Form.Item name={corePath(slot, field)} className={cellItem}>
        <InputNumber
          min={opts.min ?? 0.001}
          max={opts.max}
          precision={opts.precision}
          addonAfter={opts.unit}
          className="w-full"
          aria-label={`Core ${slot + 1} ${label}`}
        />
      </Form.Item>
    )
  }

function buildRows(references: ReferenceOptions): Row[] {
  const windingRows: Row[] = WINDING_SEGMENTS.flatMap((segment, index) => [
    { label: `Sec. Conductor (${segment})`, cell: (slot: number) => <ConductorCell slot={slot} index={index} swgGauges={references.swgGauges} /> },
    { label: `Sec. Turns (${segment})`, cell: (slot: number) => <TurnsCell slot={slot} index={index} /> },
  ])
  return [
    { label: 'RATIO', cell: text('ratio', 60, 'e.g. 200/1') },
    { label: 'Burden (VA)', cell: num('burdenVa', 'burden', { min: 0.01, max: 10000, unit: 'VA' }) },
    {
      label: 'Accuracy Class',
      cell: (slot) => (
        <Form.Item name={corePath(slot, 'accuracyClass')} className={cellItem}>
          <AutoComplete
            options={ACCURACY_CLASSES.map((value) => ({ value }))}
            filterOption
            maxLength={20}
            placeholder="e.g. 5P20"
            aria-label={`Core ${slot + 1} accuracy class`}
          />
        </Form.Item>
      ),
    },
    { label: 'ISF', cell: text('isf', 20, 'e.g. < 5') },
    { label: 'Min. Knee pt. volt.', cell: num('kneePointVoltage', 'min. knee point voltage', { min: 0.01, max: 100000, unit: 'V' }) },
    { label: 'Max. Rct @ 75°C', cell: num('maxRct', 'max. Rct at 75°C', { max: 100000, unit: 'Ω' }) },
    { label: 'Max. Exc. C/n', cell: text('maxExcitationCurrent', 60, 'e.g. 30 mA @ Vk/2') },
    { separator: true },
    { label: 'Core Dimensions (bare)', cell: (slot) => <DimensionsCell slot={slot} materials={references.coreMaterials} /> },
    { label: 'Core Material', cell: (slot) => <MaterialCell slot={slot} /> },
    { label: 'Core weight (Kg)', cell: num('coreWeightKg', 'core weight', { max: 10000, unit: 'kg' }) },
    { label: 'Sec. Total Turns', cell: (slot) => <TotalTurnsCell slot={slot} /> },
    { label: 'Sec. Ter. Marking', cell: text('secTerminalMarking', 60, 'e.g. 1S1-1S2') },
    ...windingRows,
    { label: 'Sec. Copper weight (kg)', cell: num('secCopperWeightKg', 'sec. copper weight', { max: 10000, unit: 'kg' }) },
    { label: 'Finished Core Dim.', cell: text('finishedCoreDim', 120) },
    { label: 'Sec Connection', cell: text('secConnection', 120) },
    { label: 'Wire Length', cell: num('wireLengthMm', 'wire length', { min: 1, max: 100000, precision: 0, unit: 'mm' }) },
    { label: 'Wire Colour', cell: text('wireColour', 60) },
  ]
}

/** All particulars for every CT core, laid out as Particulars × Core 1..N. */
export function CoreParticularsTable({ references }: { references: ReferenceOptions }) {
  const rows = buildRows(references)
  return (
    <div className="overflow-x-auto rounded-md border border-gray-4">
      <table className="w-full min-w-[760px] border-collapse text-sm">
        <caption className="sr-only">Core particulars</caption>
        <thead>
          <tr className="bg-brand text-gray-0">
            <th scope="col" className="w-56 border-r border-gray-0/20 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide">
              Particulars
            </th>
            {SLOTS.map((slot) => (
              <th
                key={slot}
                scope="col"
                className="border-r border-gray-0/20 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide last:border-r-0"
              >
                {`Core ${slot + 1}`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) =>
            'separator' in row ? (
              <tr key={`sep-${i}`} aria-hidden="true">
                <td colSpan={SLOTS.length + 1} className="h-3 bg-gray-2 p-0" />
              </tr>
            ) : (
              <tr key={row.label}>
                <th scope="row" className="border-r border-gray-4 bg-gray-1 px-4 py-1.5 text-left align-top font-medium text-gray-9">
                  <span className="block pt-1">{row.label}</span>
                </th>
                {SLOTS.map((slot) => (
                  <td key={slot} className="border-r border-gray-4 px-2 py-1.5 align-top last:border-r-0">
                    {row.cell(slot)}
                  </td>
                ))}
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  )
}
