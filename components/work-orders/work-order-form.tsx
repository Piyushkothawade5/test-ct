'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, App, AutoComplete, Button, Card, Descriptions, Form, Input, InputNumber, Space, Tag } from 'antd'
import {
  EditOutlined,
  LeftOutlined,
  LockOutlined,
  PlusOutlined,
  RightOutlined,
  SaveOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import {
  createWorkOrderAction,
  previewWorkOrderAction,
  suggestCustomersAction,
  suggestItemsAction,
  suggestPoNumbersAction,
  updateWorkOrderAction,
  woDefaultsAction,
} from '@/app/actions/work-orders'
import type { DerivedPreview, WorkOrderInput, WorkOrderRow } from '@/lib/work-orders/types'
import { WorkOrderSearch } from './work-order-search'

type Props = {
  row: WorkOrderRow | null
  previousId: number | null
  nextId: number | null
  canEdit: boolean
  requiredKeys: string[]
}

type Option = { value: string; label?: React.ReactNode }

const emptyValues: WorkOrderInput = {
  itemCode: '',
  woNumber: '',
  customer: '',
  poNumber: '',
  poDate: '',
  poItemNumber: '',
  quantity: null,
  specificationNote: '',
  serialStart: null,
}

const fromRow = (row: WorkOrderRow): WorkOrderInput => ({
  itemCode: row.itemCode,
  woNumber: row.woNumber,
  customer: row.customer,
  poNumber: row.poNumber ?? '',
  poDate: row.poDate ?? '',
  poItemNumber: row.poItemNumber ?? '',
  quantity: row.quantity,
  specificationNote: row.specificationNote ?? '',
  serialStart: row.serialManual ? row.serialStart : null,
})

const previewFromRow = (row: WorkOrderRow): DerivedPreview => ({
  itemId: row.itemId,
  itemCode: row.itemCode,
  ctType: row.ctType,
  customerPartCode: row.customerPartCode,
  defaultCustomer: null,
  specification: row.specification,
  serialLabel: row.serialLabel,
  serialStart: row.serialStart,
  serialEnd: row.serialEnd,
  serialManual: row.serialManual,
  serialError: null,
})

export function WorkOrderForm({ row, previousId, nextId, canEdit, requiredKeys }: Props) {
  const router = useRouter()
  const { message, modal } = App.useApp()
  const [form] = Form.useForm<WorkOrderInput>()
  const [editing, setEditing] = useState(row === null && canEdit)
  const [preview, setPreview] = useState<DerivedPreview | null>(row ? previewFromRow(row) : null)
  const [formError, setFormError] = useState<string | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [itemOptions, setItemOptions] = useState<Option[]>([])
  const [customerOptions, setCustomerOptions] = useState<Option[]>([])
  const [poOptions, setPoOptions] = useState<Option[]>([])
  const [saving, startSaving] = useTransition()
  const requestId = useRef(0)
  const promptOpen = useRef(false)
  const draftKey = 'wo-form-draft'

  useEffect(() => {
    const saved = sessionStorage.getItem(draftKey)
    if (!saved) return
    sessionStorage.removeItem(draftKey)
    try {
      const draft = JSON.parse(saved) as { rowId: number | null; values: WorkOrderInput; itemCode?: string }
      if (draft.rowId !== (row?.id ?? null)) return
      form.setFieldsValue(draft.values)
      setEditing(true)
      void refreshPreview()
    } catch {
      // ignore a corrupt draft
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const offerToCreateItem = (itemCode: string) => {
    if (promptOpen.current) return
    promptOpen.current = true
    modal.confirm({
      afterClose: () => {
        promptOpen.current = false
      },
      title: 'Item code does not exist',
      content: `Item code ${itemCode} is not in the Item master. Do you want to add it now? Your Work Order details will be kept and restored when you return.`,
      okText: 'Add item',
      cancelText: 'Not now',
      onOk: () => {
        sessionStorage.setItem(draftKey, JSON.stringify({ rowId: row?.id ?? null, values: form.getFieldsValue(true) }))
        const returnTo = row ? `/work-orders?id=${row.id}` : '/work-orders'
        router.push(`/items/new?itemCode=${encodeURIComponent(itemCode)}&returnTo=${encodeURIComponent(returnTo)}`)
      },
    })
  }

  const isNew = row === null
  const locked = Boolean(row?.tiChecked)
  const orderReadOnly = !editing || locked
  const required = (key: string) => requiredKeys.includes(key) || key === 'itemCode'

  const refreshPreview = async () => {
    const values = form.getFieldsValue()
    if (!values.itemCode?.trim()) return setPreview(null)
    const id = ++requestId.current
    const result = await previewWorkOrderAction({
      itemCode: values.itemCode,
      quantity: values.quantity ?? null,
      serialStart: values.serialStart ?? null,
      excludeId: row?.id,
    })
    if (id !== requestId.current) return
    if (result.ok) {
      setPreview(result.data)
      form.setFields([{ name: 'itemCode', errors: [] }])
      if (isNew && !form.getFieldValue('customer') && result.data.defaultCustomer) {
        form.setFieldValue('customer', result.data.defaultCustomer)
      }
    } else {
      setPreview(null)
      const message = result.fieldErrors?.itemCode ?? result.error
      form.setFields([{ name: 'itemCode', errors: [message] }])
      if (message === 'Select a valid item from the Item master' && values.itemCode.trim()) {
        offerToCreateItem(values.itemCode.trim())
      }
    }
  }

  const applyWoDefaults = async (woNumber: string) => {
    if (!isNew || !woNumber.trim()) return
    const latest = await woDefaultsAction(woNumber)
    if (!latest) return
    form.setFieldsValue({
      customer: latest.customer,
      poNumber: latest.poNumber ?? '',
      poDate: latest.poDate ?? '',
    })
    message.info('Customer, PO Number and PO Date were filled from the latest matching Work Order.')
  }

  const submit = (values: WorkOrderInput) => {
    setFormError(null)
    startSaving(async () => {
      const payload = { ...emptyValues, ...values, itemCode: values.itemCode ?? '' }
      const result = row ? await updateWorkOrderAction(row.id, payload) : await createWorkOrderAction(payload)
      if (!result.ok) {
        if (result.fieldErrors?.itemCode === 'Select a valid item from the Item master' && payload.itemCode.trim()) {
          form.setFields([{ name: 'itemCode', errors: [result.fieldErrors.itemCode] }])
          offerToCreateItem(payload.itemCode.trim())
          return
        }
        setFormError(result.error)
        if (result.fieldErrors) {
          form.setFields(Object.entries(result.fieldErrors).map(([name, error]) => ({
              name: name as keyof WorkOrderInput,
              errors: [error],
            })))
        }
        return
      }
      message.success(row ? 'Work Order updated.' : `Work Order saved as ${result.data.tiNumber}.`)
      setEditing(false)
      router.replace(`/work-orders?id=${result.data.id}`)
      router.refresh()
    })
  }

  const go = (id: number | null) => id && router.push(`/work-orders?id=${id}`)
  const rule = (key: string, label: string) => [{ required: required(key), message: `${label} is required` }]

  return (
    <div className="flex flex-col gap-4">
      <Card size="small">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Space wrap>
            <Button icon={<LeftOutlined />} disabled={!previousId} onClick={() => go(previousId)}>
              Previous
            </Button>
            <Button disabled={!nextId} onClick={() => go(nextId)}>
              Next <RightOutlined />
            </Button>
            <Button icon={<SearchOutlined />} onClick={() => setSearchOpen(true)}>
              Search
            </Button>
          </Space>
          <Space wrap>
            {row && canEdit && !editing && (
              <Button type="primary" icon={<EditOutlined />} onClick={() => setEditing(true)}>
                Edit
              </Button>
            )}
            {canEdit && row && (
              <Button icon={<PlusOutlined />} onClick={() => router.push('/work-orders')}>
                New Work Order
              </Button>
            )}
          </Space>
        </div>
      </Card>

      {!canEdit && (
        <Alert type="info" showIcon message="You have read-only access to Work Orders." />
      )}
      {locked && (
        <Alert
          type="warning"
          showIcon
          icon={<LockOutlined />}
          message="The linked TI is checked"
          description="Order fields, item and TI Number are read-only. Specification note and serial start can still be edited."
        />
      )}
      {formError && <Alert type="error" showIcon message={formError} closable onClose={() => setFormError(null)} />}

      <Form
        key={row?.id ?? 'new'}
        form={form}
        layout="vertical"
        initialValues={row ? fromRow(row) : emptyValues}
        onFinish={submit}
        requiredMark={(label, { required: isRequired }) => (
          <>
            {label}
            {isRequired && <span className="ml-1 text-red-600" aria-hidden="true">*</span>}
          </>
        )}
        disabled={saving}
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card title="Order" className="lg:col-span-2">
            <div className="grid grid-cols-1 gap-x-4 md:grid-cols-2">
              <Form.Item label="TI Number">
                <Input
                  readOnly
                  value={row?.tiNumber ?? ''}
                  placeholder="Reserved when saved"
                  suffix={locked ? <LockOutlined /> : undefined}
                />
              </Form.Item>
              <Form.Item name="itemCode" label="Our Item Code" rules={rule('itemCode', 'Our Item Code')}>
                <AutoComplete
                  disabled={orderReadOnly}
                  options={itemOptions}
                  placeholder="Search the Item master"
                  onSearch={async (term) => {
                    const items = await suggestItemsAction(term)
                    setItemOptions(
                      items.map((i) => ({
                        value: i.itemCode,
                        label: (
                          <span className="flex items-center justify-between gap-2">
                            <span>{i.itemCode}</span>
                            <span className="text-steel">{i.customerPartCode ?? i.ctType ?? ''}</span>
                          </span>
                        ),
                      })),
                    )
                  }}
                  onSelect={(value) => {
                    form.setFieldValue('itemCode', value)
                    void refreshPreview()
                  }}
                  onBlur={() => void refreshPreview()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void refreshPreview()
                  }}
                />
              </Form.Item>
              <Form.Item name="woNumber" label="Work Order Number" rules={rule('woNumber', 'Work Order Number')}>
                <Input
                  disabled={orderReadOnly}
                  maxLength={120}
                  onBlur={(e) => void applyWoDefaults(e.target.value)}
                />
              </Form.Item>
              <Form.Item name="customer" label="Customer" rules={rule('customer', 'Customer')}>
                <AutoComplete
                  disabled={orderReadOnly}
                  options={customerOptions}
                  onSearch={async (term) => {
                    setCustomerOptions((await suggestCustomersAction(term)).map((value) => ({ value })))
                  }}
                />
              </Form.Item>
              <Form.Item name="poNumber" label="PO Number" rules={rule('poNumber', 'PO Number')}>
                <AutoComplete
                  disabled={orderReadOnly}
                  options={poOptions}
                  onSearch={async (term) => {
                    setPoOptions(
                      (await suggestPoNumbersAction(term, form.getFieldValue('customer') || undefined)).map((value) => ({ value })),
                    )
                  }}
                />
              </Form.Item>
              <Form.Item name="poDate" label="PO Date" rules={rule('poDate', 'PO Date')}>
                <Input type="date" disabled={orderReadOnly} />
              </Form.Item>
              <Form.Item name="poItemNumber" label="PO Item Number" rules={rule('poItemNumber', 'PO Item Number')}>
                <Input disabled={orderReadOnly} maxLength={120} />
              </Form.Item>
              <Form.Item name="quantity" label="Quantity" rules={rule('quantity', 'Quantity')}>
                <InputNumber
                  disabled={orderReadOnly}
                  min={1}
                  max={1_000_000}
                  precision={0}
                  className="w-full"
                  onBlur={() => void refreshPreview()}
                />
              </Form.Item>
            </div>
          </Card>

          <Card title="From the Item master">
            <Descriptions column={1} size="small" colon={false} layout="vertical">
              <Descriptions.Item label="Customer Part Code">{preview?.customerPartCode ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="CT type">
                {preview?.ctType ? <Tag color="blue">{preview.ctType}</Tag> : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="Specification">{preview?.specification || '—'}</Descriptions.Item>
            </Descriptions>
          </Card>

          <Card title="Serial range" className="lg:col-span-2">
            <div className="grid grid-cols-1 gap-x-4 md:grid-cols-2">
              <Form.Item label="Generated range" extra={preview?.serialManual ? 'Manual override in use' : undefined}>
                <Input readOnly value={preview?.serialLabel ?? ''} placeholder="Enter an item and quantity" />
              </Form.Item>
              <Form.Item
                name="serialStart"
                label="Manual start (optional)"
                extra="Leave empty to continue from the last number used for this CT type and year."
              >
                <InputNumber
                  disabled={!editing}
                  min={1}
                  precision={0}
                  className="w-full"
                  onBlur={() => void refreshPreview()}
                />
              </Form.Item>
            </div>
            {preview?.serialError && <Alert type="warning" showIcon message={preview.serialError} />}
          </Card>

          <Card title="Traceability">
            <Form.Item name="specificationNote" label="Specification note" className="mb-0">
              <Input.TextArea disabled={!editing} rows={3} maxLength={500} showCount />
            </Form.Item>
          </Card>
        </div>

        {editing && (
          <div className="mt-4 flex justify-end gap-2">
            <Button
              onClick={() => {
                setEditing(isNew)
                form.resetFields()
                setFormError(null)
                setPreview(row ? previewFromRow(row) : null)
              }}
            >
              {isNew ? 'Clear' : 'Cancel'}
            </Button>
            <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={saving}>
              {isNew ? 'Save Work Order' : 'Save changes'}
            </Button>
          </div>
        )}
      </Form>

      <WorkOrderSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  )
}
