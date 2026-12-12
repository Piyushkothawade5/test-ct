'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Alert,
  App,
  AutoComplete,
  Button,
  Card,
  Col,
  Divider,
  Form,
  Input,
  InputNumber,
  Row,
  Segmented,
  Select,
  Tooltip,
} from 'antd'
import { createItem, isItemCodeAvailable, suggestDimensions, updateItem } from '@/app/actions/items'
import {
  CORE_SLOT_COUNT,
  itemTypeLabels,
  WINDING_SEGMENTS,
  type CoreElement,
  type ItemRecord,
  type ItemType,
  type ReferenceOptions,
} from '@/lib/items/types'
import { CoreSlotFields } from './core-slot-fields'
import { WindingSegmentFields } from './winding-fields'
import { DrawingField, type DrawingState } from './drawing-field'

type WindingFormValue = {
  segment: string
  turns?: number | null
  conductors: { swg?: number; quantity?: number }[]
}

type FormValues = Omit<ItemRecord, 'id' | 'updatedAt' | 'drawing' | 'primaryRatios' | 'secondaryRatios' | 'cores' | 'windings'> & {
  primaryRatios: string[]
  secondaryRatios: string[]
  cores: { elements: Partial<CoreElement>[] }[]
  windings: WindingFormValue[]
}

type Props = {
  item?: ItemRecord
  references: ReferenceOptions
  ctTypeOptions: string[]
  customerOptions: string[]
}

const CT_TYPE_SUGGESTIONS = ['Measuring', 'Protection', 'Measuring & Protection', 'PS Class']
const STANDARDS = ['IS 16227-2', 'IEC 61869-2', 'IS 2705']
const INSULATION_CLASSES = ['Y', 'A', 'E', 'B', 'F', 'H']

const uniqueOptions = (...lists: string[][]) =>
  [...new Set(lists.flat())].sort().map((value) => ({ value }))

function initialValues(item?: ItemRecord): Partial<FormValues> {
  const cores = Array.from({ length: CORE_SLOT_COUNT }, (_, i) => ({ elements: item?.cores[i]?.elements ?? [] }))
  const windings = WINDING_SEGMENTS.map((segment) => {
    const existing = item?.windings.find((w) => w.segment === segment)
    return { segment, turns: existing?.turns ?? null, conductors: existing?.conductors ?? [] }
  })
  if (!item) return { itemType: 'CT', frequencyHz: 50, primaryRatios: [], secondaryRatios: [], cores, windings }
  const { id: _id, updatedAt: _u, drawing: _d, ...rest } = item
  return {
    ...rest,
    primaryRatios: item.primaryRatios.map(String),
    secondaryRatios: item.secondaryRatios.map(String),
    cores,
    windings,
  }
}

function toPayload(values: FormValues) {
  const windingIndex: number[] = []
  const windings = values.windings.flatMap((w, i) => {
    if (w.turns === null || w.turns === undefined) return []
    windingIndex.push(i)
    return [{ segment: w.segment, turns: w.turns, conductors: w.conductors ?? [] }]
  })
  return {
    windingIndex,
    payload: {
      ...values,
      primaryRatios: (values.primaryRatios ?? []).map(Number),
      secondaryRatios: (values.secondaryRatios ?? []).map(Number),
      cores: values.cores.map((c) => ({ elements: c.elements ?? [] })),
      windings,
    },
  }
}

const ratioRule = {
  validator: async (_: unknown, values: string[] = []) => {
    if (values.some((v) => !/^\d+(\.\d+)?$/.test(v.trim()) || Number(v) <= 0)) {
      throw new Error('Ratios must be positive numbers')
    }
  },
}

export function ItemForm({ item, references, ctTypeOptions, customerOptions }: Props) {
  const [form] = Form.useForm<FormValues>()
  const { message } = App.useApp()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [formError, setFormError] = useState<string | null>(null)
  const [drawing, setDrawing] = useState<DrawingState>({ file: null, removeExisting: false })
  const [dimensionHint, setDimensionHint] = useState<string | null>(null)
  const itemType = (Form.useWatch('itemType', form) ?? 'CT') as ItemType

  async function prefillDimensions() {
    const code = form.getFieldValue('customerPartCode')?.trim()
    if (!code || form.getFieldValue('dimensions')) return
    const result = await suggestDimensions(code, item?.id)
    if (result.status === 'agreed') {
      form.setFieldValue('dimensions', result.dimensions)
      setDimensionHint(`Pre-filled from ${result.count} earlier item${result.count > 1 ? 's' : ''} with this customer part code.`)
    } else if (result.status === 'conflict') {
      setDimensionHint('Earlier items with this customer part code have different dimensions, so nothing was pre-filled.')
    } else {
      setDimensionHint(null)
    }
  }

  async function syncDrawing(id: number) {
    if (drawing.file) {
      const body = new FormData()
      body.append('file', drawing.file)
      const res = await fetch(`/api/items/${id}/drawing`, { method: 'POST', body })
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'Drawing upload failed')
    } else if (drawing.removeExisting) {
      const res = await fetch(`/api/items/${id}/drawing`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Could not remove the drawing')
    }
  }

  function onFinish(values: FormValues) {
    setFormError(null)
    const { payload, windingIndex } = toPayload(values)
    startTransition(async () => {
      const result = item ? await updateItem(item.id, payload) : await createItem(payload)
      if (!result.ok) {
        setFormError(result.error)
        if (result.fieldErrors) {
          form.setFields(
            Object.entries(result.fieldErrors).map(([key, error]) => {
              const path: (string | number)[] = key.split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p))
              if (path[0] === 'windings' && typeof path[1] === 'number') path[1] = windingIndex[path[1]] ?? path[1]
              return { name: path as never, errors: [error] }
            }),
          )
        }
        return
      }
      const id = result.data.id
      try {
        await syncDrawing(id)
        message.success(item ? 'Item updated' : 'Item created')
        router.push(`/items/${id}`)
      } catch (error) {
        message.warning(`Item saved, but ${(error as Error).message.toLowerCase()}.`)
        router.push(`/items/${id}/edit`)
      }
      router.refresh()
    })
  }

  return (
    <Form<FormValues>
      form={form}
      layout="vertical"
      requiredMark="optional"
      initialValues={initialValues(item)}
      onFinish={onFinish}
      onFinishFailed={() => setFormError('Please fix the highlighted fields.')}
      scrollToFirstError={{ behavior: 'smooth', block: 'center' }}
      disabled={pending}
      className="flex flex-col gap-4"
    >
      {formError && <Alert type="error" showIcon message={formError} closable onClose={() => setFormError(null)} />}

      <Card title="Identity">
        <Form.Item
          name="itemType"
          label="Item code type"
          extra={
            itemType === 'CT'
              ? 'CT items can be used on Work Orders and Technical Instructions.'
              : 'VT items can be used on Work Orders only.'
          }
        >
          <Segmented<ItemType>
            options={[
              { value: 'CT', label: itemTypeLabels.CT },
              {
                value: 'VT',
                disabled: true,
                label: (
                  <Tooltip title="VT fields haven't been defined yet">
                    <span>{itemTypeLabels.VT}</span>
                  </Tooltip>
                ),
              },
            ]}
          />
        </Form.Item>
        <Row gutter={16}>
          <Col xs={24} md={12} lg={6}>
            <Form.Item
              name="itemCode"
              label="Our Item Code"
              required
              validateDebounce={400}
              rules={[
                { required: true, message: 'Item code is required' },
                { pattern: /^[0-9]{1,12}$/, message: 'Digits only, up to 12' },
                {
                  validator: async (_, value) => {
                    if (!value || !/^[0-9]{1,12}$/.test(value)) return
                    if (!(await isItemCodeAvailable(value, item?.id))) throw new Error('Item code already exists')
                  },
                },
              ]}
            >
              <Input inputMode="numeric" maxLength={12} autoComplete="off" placeholder="e.g. 100245" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} lg={6}>
            <Form.Item name="ctType" label="CT Type">
              <AutoComplete
                options={uniqueOptions(CT_TYPE_SUGGESTIONS, ctTypeOptions)}
                filterOption
                placeholder="e.g. Protection"
                maxLength={60}
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} lg={6}>
            <Form.Item name="customerPartCode" label="Customer Part Code">
              <Input maxLength={60} onBlur={prefillDimensions} />
            </Form.Item>
          </Col>
          <Col xs={24} md={12} lg={6}>
            <Form.Item name="defaultCustomer" label="Default Customer">
              <AutoComplete options={uniqueOptions(customerOptions)} filterOption maxLength={120} />
            </Form.Item>
          </Col>
        </Row>
      </Card>

      {itemType === 'CT' ? (
        <>
          <Card title="Electrical">
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="primaryRatios"
                  label="Primary ratios (A)"
                  rules={[ratioRule]}
                  extra="Type a value and press Enter. Multiple values for multi-ratio CTs."
                >
                  <Select mode="tags" tokenSeparators={[',', ' ']} open={false} suffixIcon={null} placeholder="e.g. 100, 200" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="secondaryRatios" label="Secondary ratios (A)" rules={[ratioRule]}>
                  <Select mode="tags" tokenSeparators={[',', ' ']} open={false} suffixIcon={null} placeholder="e.g. 1, 5" />
                </Form.Item>
              </Col>
            </Row>
          </Card>

          <Card title="Core particulars">
            <Form.List name="cores">
              {(fields) => (
                <div className="flex flex-col">
                  {fields.map((field, i) => (
                    <div key={field.key}>
                      {i > 0 && <Divider />}
                      <CoreSlotFields slot={field.name} materials={references.coreMaterials} />
                    </div>
                  ))}
                </div>
              )}
            </Form.List>
          </Card>

          <Card title="Windings">
            <Form.List name="windings">
              {(fields) => (
                <div className="flex flex-col gap-3">
                  {fields.map((field) => (
                    <WindingSegmentFields
                      key={field.key}
                      index={field.name}
                      segment={WINDING_SEGMENTS[field.name]}
                      swgGauges={references.swgGauges}
                    />
                  ))}
                </div>
              )}
            </Form.List>
          </Card>

          <Card title="Specifications">
            <Row gutter={16}>
              <Col xs={24} md={8}>
                <Form.Item name="bil" label="BIL">
                  <Input maxLength={60} placeholder="e.g. 0.72/3 kV" />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="frequencyHz" label="Frequency">
                  <InputNumber min={1} max={1000} precision={0} addonAfter="Hz" className="w-full" />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="stc" label="STC">
                  <Input maxLength={60} placeholder="e.g. 40 kA / 1 s" />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="secondaryConnection" label="Secondary connection">
                  <Input maxLength={120} />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="wireLengthMm" label="Wire length">
                  <InputNumber min={1} max={100000} precision={0} addonAfter="mm" className="w-full" />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="wireColour" label="Wire colour">
                  <Input maxLength={60} />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="secondaryTerminal" label="Secondary terminal">
                  <Input maxLength={120} />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item
                  name="dimensions"
                  label="Dimensions (CT final)"
                  extra={dimensionHint ?? 'Pre-filled only when all earlier items with the same customer part code agree.'}
                >
                  <Input maxLength={120} placeholder="e.g. 120 × 80 × 45 mm" onChange={() => setDimensionHint(null)} />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="referenceStandard" label="Reference standard">
                  <AutoComplete options={STANDARDS.map((value) => ({ value }))} filterOption maxLength={60} />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="insulationClass" label="Insulation class">
                  <Select allowClear options={INSULATION_CLASSES.map((value) => ({ value, label: `Class ${value}` }))} />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="gaDrawing" label="GA drawing no.">
                  <Input maxLength={60} />
                </Form.Item>
              </Col>
            </Row>
          </Card>

          <Card title="Drawing">
            <DrawingField itemId={item?.id} existing={item?.drawing ?? null} value={drawing} onChange={setDrawing} />
          </Card>
        </>
      ) : (
        <Card>
          <Alert type="info" showIcon message="VT item fields will be added once they are defined." />
        </Card>
      )}

      <div className="sticky bottom-0 z-10 -mx-1 flex justify-end gap-2 border-t border-gray-4 bg-gray-0 px-1 py-3">
        <Link href={item ? `/items/${item.id}` : '/items'}>
          <Button disabled={pending}>Cancel</Button>
        </Link>
        <Button type="primary" htmlType="submit" loading={pending}>
          {item ? 'Save changes' : 'Create item'}
        </Button>
      </div>
    </Form>
  )
}
