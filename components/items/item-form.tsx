'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeftOutlined, ArrowRightOutlined, CheckOutlined } from '@ant-design/icons'
import {
  Alert,
  App,
  AutoComplete,
  Button,
  Card,
  Col,
  Form,
  Input,
  InputNumber,
  Radio,
  Row,
  Select,
  Steps,
  Tabs,
  Typography,
} from 'antd'
import { createItem, isItemCodeAvailable, suggestDimensions, updateItem } from '@/app/actions/items'
import { isCoreUsed } from '@/lib/items/format'
import {
  CORE_SLOT_COUNT,
  emptyCoreSlot,
  WINDING_SEGMENTS,
  type CoreElement,
  type CoreSlot,
  type ItemRecord,
  type ItemType,
  type ReferenceOptions,
} from '@/lib/items/types'
import { CoreSlotFields } from './core-slot-fields'
import { DrawingField, type DrawingState } from './drawing-field'

type WindingFormValue = {
  segment: string
  turns?: number | null
  conductors: { swg?: number; quantity?: number }[]
}

type CoreFormValue = Omit<CoreSlot, 'elements' | 'windings'> & {
  elements: Partial<CoreElement>[]
  windings: WindingFormValue[]
}

type FormValues = Omit<ItemRecord, 'id' | 'updatedAt' | 'drawing' | 'primaryRatios' | 'secondaryRatios' | 'cores'> & {
  primaryRatios: string[]
  secondaryRatios: string[]
  cores: CoreFormValue[]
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
const RATED_VOLTAGES = ['0.66 kV', '1.1 kV', '3.3 kV', '6.6 kV', '11 kV', '22 kV', '33 kV']

/** Top-level form fields owned by each wizard step; used for per-step validation and error routing. */
const STEPS = [
  { title: 'Item type', fields: ['itemType'] },
  { title: 'Identity', fields: ['itemCode', 'ctType', 'customerPartCode', 'defaultCustomer'] },
  {
    title: 'Electrical details',
    fields: ['primaryRatios', 'secondaryRatios', 'ratedVoltage', 'stc', 'bil', 'frequencyHz', 'referenceStandard'],
  },
  { title: 'Core details', fields: ['cores'] },
  {
    title: 'Additional details',
    fields: [
      'dimensions',
      'gaDrawing',
      'insulationClass',
      'refTi',
      'primaryTurns',
      'primaryCopper',
      'former',
      'primaryLengthMm',
      'primaryWeightKg',
      'secondaryTerminal',
      'totalWeightKg',
    ],
  },
] as const

const LAST_STEP = STEPS.length - 1

const stepOfField = (field: string | number | undefined) => {
  const index = STEPS.findIndex((s) => (s.fields as readonly (string | number | undefined)[]).includes(field))
  return index === -1 ? 0 : index
}

const uniqueOptions = (...lists: string[][]) =>
  [...new Set(lists.flat())].sort().map((value) => ({ value }))

function toCoreFormValue(core: CoreSlot | undefined): CoreFormValue {
  const base = { ...emptyCoreSlot(), ...core }
  return {
    ...base,
    windings: WINDING_SEGMENTS.map((segment) => {
      const existing = base.windings.find((w) => w.segment === segment)
      return { segment, turns: existing?.turns ?? null, conductors: existing?.conductors ?? [] }
    }),
  }
}

function initialValues(item?: ItemRecord): Partial<FormValues> {
  const cores = Array.from({ length: CORE_SLOT_COUNT }, (_, i) => toCoreFormValue(item?.cores[i]))
  if (!item) return { itemType: 'CT', frequencyHz: 50, primaryRatios: [], secondaryRatios: [], cores }
  const { id: _id, updatedAt: _u, drawing: _d, ...rest } = item
  return {
    ...rest,
    primaryRatios: item.primaryRatios.map(String),
    secondaryRatios: item.secondaryRatios.map(String),
    cores,
  }
}

/** Drops unused winding segments; returns, per core, the form index of each kept segment so server errors map back. */
function toPayload(values: FormValues) {
  const windingIndex: number[][] = []
  const cores = values.cores.map((core, ci) => {
    windingIndex[ci] = []
    const windings = core.windings.flatMap((w, wi) => {
      if (w.turns === null || w.turns === undefined) return []
      windingIndex[ci].push(wi)
      return [{ segment: w.segment, turns: w.turns, conductors: w.conductors ?? [] }]
    })
    return { ...core, elements: core.elements ?? [], windings }
  })
  return {
    windingIndex,
    payload: {
      ...values,
      primaryRatios: (values.primaryRatios ?? []).map(Number),
      secondaryRatios: (values.secondaryRatios ?? []).map(Number),
      cores,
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

function ItemTypeStep() {
  return (
    <Form.Item name="itemType" label="Which kind of item are you setting up?" className="!mb-0">
      <Radio.Group className="w-full">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Radio value="CT" className="!m-0 rounded-md border border-gray-4 p-4">
            <div className="flex flex-col gap-1">
              <Typography.Text strong>CT (standard)</Typography.Text>
              <Typography.Text type="secondary" className="text-sm">
                Current transformer. Usable on Work Orders and Technical Instructions.
              </Typography.Text>
            </div>
          </Radio>
          <Radio value="VT" disabled className="!m-0 rounded-md border border-gray-4 p-4">
            <div className="flex flex-col gap-1">
              <Typography.Text strong>VT (non-standard)</Typography.Text>
              <Typography.Text type="secondary" className="text-sm">
                {"Fields haven't been defined yet. Work Orders only."}
              </Typography.Text>
            </div>
          </Radio>
        </div>
      </Radio.Group>
    </Form.Item>
  )
}

function CoreTabs({ references }: { references: ReferenceOptions }) {
  const form = Form.useFormInstance<FormValues>()
  const cores = (Form.useWatch('cores', form) ?? []) as CoreSlot[]
  return (
    <Form.List name="cores">
      {(fields) => (
        <Tabs
          items={fields.map((field, i) => ({
            key: String(field.key),
            forceRender: true,
            label: (
              <span className="flex items-center gap-2">
                {`Core ${i + 1}`}
                {cores[i] && isCoreUsed(cores[i]) ? null : (
                  <Typography.Text type="secondary" className="text-xs">
                    (unused)
                  </Typography.Text>
                )}
              </span>
            ),
            children: (
              <CoreSlotFields slot={field.name} materials={references.coreMaterials} swgGauges={references.swgGauges} />
            ),
          }))}
        />
      )}
    </Form.List>
  )
}

export function ItemForm({ item, references, ctTypeOptions, customerOptions }: Props) {
  const [form] = Form.useForm<FormValues>()
  const { message } = App.useApp()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [formError, setFormError] = useState<string | null>(null)
  const [drawing, setDrawing] = useState<DrawingState>({ file: null, removeExisting: false })
  const [dimensionHint, setDimensionHint] = useState<string | null>(null)
  const [current, setCurrent] = useState(item ? 1 : 0)
  const [furthest, setFurthest] = useState(item ? LAST_STEP : 0)
  const [errorSteps, setErrorSteps] = useState<Set<number>>(new Set())
  const itemType = (Form.useWatch('itemType', form) ?? 'CT') as ItemType

  async function validateStep(step: number) {
    try {
      await form.validateFields([...STEPS[step].fields], { recursive: true })
      setErrorSteps((prev) => {
        const next = new Set(prev)
        next.delete(step)
        return next
      })
      return true
    } catch {
      setErrorSteps((prev) => new Set(prev).add(step))
      return false
    }
  }

  async function goTo(target: number) {
    if (target === current) return
    if (target > current && !(await validateStep(current))) {
      setFormError('Please fix the highlighted fields before continuing.')
      return
    }
    setFormError(null)
    setCurrent(target)
    setFurthest((f) => Math.max(f, target))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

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

  function showErrorsFrom(fieldNames: (string | number)[][]) {
    const steps = new Set(fieldNames.map((name) => stepOfField(name[0])))
    setErrorSteps(steps)
    if (steps.size) setCurrent(Math.min(...steps))
  }

  async function submit() {
    let values: FormValues
    try {
      await form.validateFields({ recursive: true })
      values = form.getFieldsValue(true) as FormValues
    } catch (error) {
      setFormError('Please fix the highlighted fields.')
      showErrorsFrom(((error as { errorFields?: { name: (string | number)[] }[] }).errorFields ?? []).map((f) => f.name))
      return
    }
    setFormError(null)
    const { payload, windingIndex } = toPayload(values)
    startTransition(async () => {
      const result = item ? await updateItem(item.id, payload) : await createItem(payload)
      if (!result.ok) {
        setFormError(result.error)
        if (result.fieldErrors) {
          const fields = Object.entries(result.fieldErrors).map(([key, error]) => {
            const path: (string | number)[] = key.split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p))
            if (path[0] === 'cores' && path[2] === 'windings' && typeof path[1] === 'number' && typeof path[3] === 'number') {
              path[3] = windingIndex[path[1]]?.[path[3]] ?? path[3]
            }
            return { name: path as never, errors: [error] }
          })
          form.setFields(fields)
          showErrorsFrom(fields.map((f) => f.name as (string | number)[]))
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
      disabled={pending}
      className="flex flex-col gap-4"
    >
      <Card size="small">
        <Steps
          current={current}
          onChange={goTo}
          size="small"
          responsive
          items={STEPS.map((step, i) => ({
            title: step.title,
            disabled: pending || i > furthest + (i === current + 1 ? 1 : 0),
            status: errorSteps.has(i) ? 'error' : undefined,
          }))}
        />
      </Card>

      {formError && <Alert type="error" showIcon message={formError} closable onClose={() => setFormError(null)} />}

      <Card title={`Step ${current + 1} of ${STEPS.length}: ${STEPS[current].title}`}>
        <div hidden={current !== 0}>
          <ItemTypeStep />
        </div>

        <div hidden={current !== 1}>
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="itemCode"
                label="Item code"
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
            <Col xs={24} md={12}>
              <Form.Item name="ctType" label="CT type">
                <AutoComplete
                  options={uniqueOptions(CT_TYPE_SUGGESTIONS, ctTypeOptions)}
                  filterOption
                  placeholder="e.g. Protection"
                  maxLength={60}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="customerPartCode" label="Customer part code">
                <Input maxLength={60} onBlur={prefillDimensions} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="defaultCustomer" label="Default customer">
                <AutoComplete options={uniqueOptions(customerOptions)} filterOption maxLength={120} />
              </Form.Item>
            </Col>
          </Row>
        </div>

        <div hidden={current !== 2}>
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="primaryRatios"
                label="Ratio: primary (A)"
                rules={[ratioRule]}
                extra="Type a value and press Enter. Add several for multi-ratio CTs."
              >
                <Select mode="tags" tokenSeparators={[',', ' ']} open={false} suffixIcon={null} placeholder="e.g. 100, 200" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="secondaryRatios" label="Ratio: secondary (A)" rules={[ratioRule]}>
                <Select mode="tags" tokenSeparators={[',', ' ']} open={false} suffixIcon={null} placeholder="e.g. 1, 5" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="ratedVoltage" label="Rated voltage">
                <AutoComplete options={RATED_VOLTAGES.map((value) => ({ value }))} filterOption maxLength={60} placeholder="e.g. 11 kV" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="stc" label="STC">
                <Input maxLength={60} placeholder="e.g. 40 kA / 1 s" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="bil" label="Insulation level">
                <Input maxLength={60} placeholder="e.g. 12/28/75 kV" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="frequencyHz" label="Frequency">
                <InputNumber min={1} max={1000} precision={0} addonAfter="Hz" className="w-full" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="referenceStandard" label="Reference standard">
                <AutoComplete options={STANDARDS.map((value) => ({ value }))} filterOption maxLength={60} />
              </Form.Item>
            </Col>
          </Row>
        </div>

        <div hidden={current !== 3}>
          {itemType === 'CT' ? (
            <CoreTabs references={references} />
          ) : (
            <Alert type="info" showIcon message="VT core fields will be added once they are defined." />
          )}
        </div>

        <div hidden={current !== 4} className="flex flex-col gap-4">
          <Row gutter={16}>
            <Col xs={24} md={12} lg={8}>
              <Form.Item
                name="dimensions"
                label="CT final dimensions"
                extra={dimensionHint ?? 'Pre-filled only when every earlier item with the same customer part code agrees.'}
              >
                <Input maxLength={120} placeholder="e.g. 120 × 80 × 45 mm" onChange={() => setDimensionHint(null)} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="gaDrawing" label="GA drawing no.">
                <Input maxLength={60} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="insulationClass" label="Insulation class">
                <Select allowClear options={INSULATION_CLASSES.map((value) => ({ value, label: `Class ${value}` }))} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="refTi" label="Reference TI">
                <Input maxLength={60} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="primaryTurns" label="Primary turns">
                <InputNumber min={1} max={100000} precision={0} className="w-full" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="primaryCopper" label="Primary copper">
                <Input maxLength={120} placeholder="e.g. 25 × 3 mm strip" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="former" label="Former">
                <Input maxLength={120} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="primaryLengthMm" label="Primary length">
                <InputNumber min={0.1} max={100000} addonAfter="mm" className="w-full" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="primaryWeightKg" label="Primary weight">
                <InputNumber min={0.001} max={10000} addonAfter="kg" className="w-full" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="secondaryTerminal" label="Secondary terminal">
                <Input maxLength={120} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="totalWeightKg" label="Total weight">
                <InputNumber min={0.001} max={10000} addonAfter="kg" className="w-full" />
              </Form.Item>
            </Col>
          </Row>
          <div className="flex flex-col gap-2">
            <Typography.Text strong>GA drawing file</Typography.Text>
            <DrawingField itemId={item?.id} existing={item?.drawing ?? null} value={drawing} onChange={setDrawing} />
          </div>
        </div>
      </Card>

      <div className="sticky bottom-0 z-10 -mx-1 flex items-center justify-between gap-2 border-t border-gray-4 bg-gray-0 px-1 py-3">
        <Link href={item ? `/items/${item.id}` : '/items'}>
          <Button disabled={pending}>Cancel</Button>
        </Link>
        <div className="flex gap-2">
          <Button icon={<ArrowLeftOutlined />} disabled={current === 0 || pending} onClick={() => goTo(current - 1)}>
            Back
          </Button>
          {current < LAST_STEP ? (
            <Button type="primary" onClick={() => goTo(current + 1)} disabled={pending}>
              Next
              <ArrowRightOutlined />
            </Button>
          ) : (
            <Button type="primary" icon={<CheckOutlined />} loading={pending} onClick={submit}>
              {item ? 'Save changes' : 'Create item'}
            </Button>
          )}
          {item && current < LAST_STEP && (
            <Button icon={<CheckOutlined />} loading={pending} onClick={submit}>
              Save changes
            </Button>
          )}
        </div>
      </div>
    </Form>
  )
}
