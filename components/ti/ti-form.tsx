'use client'

import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Alert, App, Button, Card, Col, ConfigProvider, Descriptions, Flex, Form, Input, InputNumber, Modal, Row, Select, Space, Steps, Typography } from 'antd'
import type { ThemeConfig } from 'antd'

// Locked/read-only fields keep full-contrast text so values stay readable.
const readableDisabledTheme: ThemeConfig = {
  token: {
    colorTextDisabled: 'rgba(0, 0, 0, 0.88)',
    colorBgContainerDisabled: '#f5f5f5',
  },
  components: {
    Select: { multipleItemColorDisabled: 'rgba(0, 0, 0, 0.88)', multipleItemBorderColorDisabled: '#d9d9d9' },
  },
}
import { CheckOutlined, CloseOutlined, FileExcelOutlined, FilePdfOutlined, LeftOutlined, LockOutlined, RightOutlined, SaveOutlined, SendOutlined, UndoOutlined } from '@ant-design/icons'
import { checkTiAction, rejectTiAction, reopenTiAction, saveTiAction } from '@/app/actions/ti'
import { correctionFields, type TiCorrection, type TiInput, type TiRow } from '@/lib/ti/types'
import { TiStatusTag } from './ti-status-tag'

type Props = {
  ti: TiRow
  canEdit: boolean
  canReview: boolean
  isAdmin: boolean
  userId: string
  previousId: number | null
  nextId: number | null
  from: string
  approverName: string | null
}

const fieldLabel = (value: string) => correctionFields.find((f) => f.value === value)?.label ?? value

const toForm = (ti: TiRow): TiInput => ({
  note: ti.note ?? '',
  electrical: ti.data.electrical,
  spec: ti.data.spec,
  cores: ti.data.cores,
})

const dash = (value: unknown, reason: string) =>
  value === null || value === undefined || value === '' ? <Typography.Text type="secondary">{reason}</Typography.Text> : String(value)

export function TiForm({ ti, canEdit, canReview, isAdmin, userId, previousId, nextId, from, approverName }: Props) {
  const router = useRouter()
  const { message, modal } = App.useApp()
  const [form] = Form.useForm<TiInput>()
  const [pending, startTransition] = useTransition()
  const [coreErrors, setCoreErrors] = useState<Record<string, string>>({})
  const [rejecting, setRejecting] = useState(false)
  const [reopening, setReopening] = useState(false)
  const [corrections, setCorrections] = useState<TiCorrection[]>([{ field: '', message: '', suggested: '' }])
  const [rejectNote, setRejectNote] = useState('')
  const [reopenReason, setReopenReason] = useState('')

  const locked = ti.status === 'checked'
  const editable = canEdit && !locked
  const prepared = ti.preparedBy != null
  const ownTi = ti.createdById === userId || ti.preparedBy?.id === userId
  const flagged = useMemo(() => new Map(ti.corrections.map((c) => [c.field, c])), [ti.corrections])
  const { order, item } = ti.data

  const suffix = `?from=${from}`
  const go = (id: number | null) => router.push(id ? `/ti/view/${id}${suffix}` : `/ti/${from === 'register' ? '' : from}`)

  const currentValue = (field: string): string => {
    if (field === 'note') return ti.note ?? ''
    if (field.startsWith('cores.')) {
      const core = ti.data.cores[Number(field.slice(6))]
      return core ? [core.ratio, core.burdenVa != null ? `${core.burdenVa} VA` : '', core.accuracyClass].filter(Boolean).join(' · ') : ''
    }
    const [group, key] = field.split('.') as ['electrical' | 'spec', string]
    const value = (ti.data[group] as Record<string, unknown>)[key]
    return Array.isArray(value) ? value.join(', ') : value == null ? '' : String(value)
  }

  const applySuggestion = (field: string, suggested: string) => {
    const path = field.split('.')
    const isRatio = field.endsWith('Ratios')
    const value = isRatio
      ? suggested.split(/[,\s]+/).filter(Boolean).map(Number).filter((n) => Number.isFinite(n) && n > 0)
      : field === 'spec.frequencyHz'
        ? Number(suggested)
        : suggested
    form.setFieldValue(path as unknown as ['note'], value)
    message.success('Suggested value applied. Review it, then send for checking.')
  }

  const flag = (field: string) => {
    const correction = flagged.get(field)
    if (!correction) return {}
    return {
      validateStatus: 'warning' as const,
      help: (
        <Flex vertical gap={4}>
          <span>Checker: {correction.message}</span>
          {correction.suggested ? (
            <Space size={8} wrap>
              <span>
                Correct value: <strong>{correction.suggested}</strong>
              </span>
              {editable ? (
                <Button size="small" type="link" style={{ padding: 0, height: 'auto' }} onClick={() => applySuggestion(field, correction.suggested ?? '')}>
                  Use this value
                </Button>
              ) : null}
            </Space>
          ) : null}
        </Flex>
      ),
    }
  }

  const applyErrors = (fieldErrors?: Record<string, string>) => {
    if (!fieldErrors) return
    setCoreErrors(Object.fromEntries(Object.entries(fieldErrors).filter(([k]) => k.startsWith('cores.'))))
    form.setFields(
      Object.entries(fieldErrors)
        .filter(([k]) => !k.startsWith('cores.'))
        .map(([key, error]) => ({ name: key.split('.') as unknown as ['note'], errors: [error] })),
    )
  }

  const save = (submit: boolean) => {
    setCoreErrors({})
    startTransition(async () => {
      const result = await saveTiAction(ti.id, form.getFieldsValue(true) as TiInput, submit)
      if (!result.ok) {
        applyErrors(result.fieldErrors)
        message.error(result.error)
        return
      }
      message.success(submit ? 'Sent for checking.' : 'Draft saved.')
      if (submit) go(nextId)
      else router.refresh()
    })
  }

  const approve = () =>
    modal.confirm({
      title: `Check ${ti.tiNumber}?`,
      content: `This locks the TI and records you as the checker${approverName ? `, with ${approverName} as approver` : ''}.`,
      okText: 'Check TI',
      onOk: async () => {
        const result = await checkTiAction(ti.id)
        if (!result.ok) {
          message.error(result.error)
          return
        }
        message.success('TI checked and locked.')
        go(nextId)
      },
    })

  const submitReject = () =>
    startTransition(async () => {
      const result = await rejectTiAction(ti.id, corrections.filter((c) => c.field && c.message.trim()), rejectNote)
      if (!result.ok) {
        message.error(result.error)
        return
      }
      message.success('Sent back for correction.')
      setRejecting(false)
      go(nextId)
    })

  const submitReopen = () =>
    startTransition(async () => {
      const result = await reopenTiAction(ti.id, reopenReason)
      if (!result.ok) {
        message.error(result.error)
        return
      }
      message.success('TI reopened as a new revision.')
      setReopening(false)
      router.refresh()
    })

  const stage = locked ? 3 : ti.status === 'rejected' ? 0 : prepared ? 2 : 0
  const canCheckThis = canReview && ti.status === 'pending_check' && prepared && !ownTi

  return (
    <Flex vertical gap={16}>
      <Card size="small">
        <Flex justify="space-between" align="center" gap={16} wrap>
          <Space size={12} wrap>
            <Typography.Title level={4} style={{ margin: 0 }}>
              {ti.tiNumber}
              {ti.revision > 0 ? ` · Rev ${ti.revision}` : ''}
            </Typography.Title>
            <TiStatusTag status={ti.status} prepared={prepared} />
            {locked ? <LockOutlined aria-label="Locked" /> : null}
          </Space>
          <Space wrap>
            <Button icon={<FileExcelOutlined />} href={`/api/ti/${ti.id}/export?format=xlsx`}>
              Excel
            </Button>
            <Button icon={<FilePdfOutlined />} href={`/api/ti/${ti.id}/export?format=pdf`}>
              PDF
            </Button>
            <Link href={previousId ? `/ti/view/${previousId}${suffix}` : '#'} aria-disabled={!previousId}>
              <Button icon={<LeftOutlined />} disabled={!previousId}>
                Previous
              </Button>
            </Link>
            <Link href={nextId ? `/ti/view/${nextId}${suffix}` : '#'} aria-disabled={!nextId}>
              <Button icon={<RightOutlined />} iconPlacement="end" disabled={!nextId}>
                Next
              </Button>
            </Link>
          </Space>
        </Flex>
        <Steps
          size="small"
          style={{ marginTop: 16 }}
          current={stage}
          status={ti.status === 'rejected' ? 'error' : undefined}
          items={[
            { title: 'Created', description: `Work Order ${order.woNumber}` },
            { title: 'Prepare', description: ti.status === 'rejected' ? 'Needs corrections' : prepared ? ti.preparedBy?.name : 'To do' },
            { title: 'Check', description: ti.checkedBy ? ti.checkedBy.name : 'Pending' },
            { title: 'Approved', description: ti.approver ? ti.approver.name : '—' },
            {
              title: 'Print labels',
              description: locked ? (
                <Space size={8} wrap>
                  <a href={`/label-print?ti=${ti.id}`} target="_blank" rel="noopener noreferrer">
                    Print
                  </a>
                  <a href={`/label-designer?item=${encodeURIComponent(order.itemCode)}&ti=${ti.id}`} target="_blank" rel="noopener noreferrer">
                    Design
                  </a>
                </Space>
              ) : (
                'After check'
              ),
            },
          ]}
        />
      </Card>

      {ti.status === 'rejected' ? (
        <Alert
          type="warning"
          showIcon
          message="The checker sent this TI back"
          description={
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {ti.corrections.map((c) => (
                <li key={c.field}>
                  <strong>{fieldLabel(c.field)}:</strong> {c.message}
                  {c.suggested ? (
                    <>
                      {' '}
                      Correct value: <strong>{c.suggested}</strong>
                    </>
                  ) : null}
                </li>
              ))}
              {ti.rejectionNote ? <li>{ti.rejectionNote}</li> : null}
            </ul>
          }
        />
      ) : null}
      {locked ? (
        <Alert
          type="success"
          showIcon
          message={`Checked by ${ti.checkedBy?.name ?? 'checker'} on ${ti.checkedAt}`}
          description="This TI is locked. An administrator can reopen it as a new revision."
        />
      ) : null}
      {ti.revisionNote && !locked ? <Alert type="info" showIcon message={`Revision ${ti.revision}: ${ti.revisionNote}`} /> : null}

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={8}>
          <Card title="From the Work Order" size="small">
            <Descriptions column={1} size="small" colon={false} styles={{ label: { width: 150 } }}>
              <Descriptions.Item label="TI date">{ti.tiDate}</Descriptions.Item>
              <Descriptions.Item label="Customer">{order.customerName}</Descriptions.Item>
              <Descriptions.Item label="Customer order">{dash(order.customerOrderNumber, 'None')}</Descriptions.Item>
              <Descriptions.Item label="Order date">{dash(order.customerOrderDate, 'None')}</Descriptions.Item>
              <Descriptions.Item label="Work Order">{order.woNumber}</Descriptions.Item>
              <Descriptions.Item label="PO item">{dash(order.poItemNumber, 'None')}</Descriptions.Item>
              <Descriptions.Item label="Quantity">{order.quantity}</Descriptions.Item>
              <Descriptions.Item label="Serial range">{dash(order.serialLabel, 'Not generated')}</Descriptions.Item>
              <Descriptions.Item label="Item code">{order.itemCode}</Descriptions.Item>
              <Descriptions.Item label="Customer part code">{dash(order.customerPartCode, 'None')}</Descriptions.Item>
              <Descriptions.Item label="CT type">{dash(order.ctType, 'None')}</Descriptions.Item>
            </Descriptions>
          </Card>

          <Card title="Calculated values" size="small" style={{ marginTop: 16 }} extra={<Typography.Text type="secondary">From the Item master</Typography.Text>}>
            <Descriptions column={1} size="small" colon={false} styles={{ label: { width: 150 } }}>
              <Descriptions.Item label="Primary turns">{dash(item.primaryTurns, 'Not set on the Item master')}</Descriptions.Item>
              <Descriptions.Item label="Primary copper">{dash(item.primaryCopper, 'Not set on the Item master')}</Descriptions.Item>
              <Descriptions.Item label="Primary length">{dash(item.primaryLengthMm == null ? null : `${item.primaryLengthMm} mm`, 'Not set on the Item master')}</Descriptions.Item>
              <Descriptions.Item label="Primary weight">{dash(item.primaryWeightKg == null ? null : `${item.primaryWeightKg} kg`, 'Not set on the Item master')}</Descriptions.Item>
              <Descriptions.Item label="Total weight">{dash(item.totalWeightKg == null ? null : `${item.totalWeightKg} kg`, 'Not set on the Item master')}</Descriptions.Item>
              <Descriptions.Item label="Former">{dash(item.former, 'Not set on the Item master')}</Descriptions.Item>
            </Descriptions>
          </Card>
        </Col>

        <Col xs={24} xl={16}>
          <ConfigProvider theme={readableDisabledTheme}>
          <Form form={form} layout="vertical" initialValues={toForm(ti)} disabled={!editable || pending} requiredMark="optional">
            <Card title="Electrical details" size="small">
              <Row gutter={16}>
                <Col xs={24} md={12}>
                  <Form.Item name={['electrical', 'primaryRatios']} label="Ratio: primary (A)" {...flag('electrical.primaryRatios')} extra="Type a value and press Enter. Add several for multi-ratio CTs.">
                    <Select mode="tags" tokenSeparators={[',']} open={false} suffixIcon={null} placeholder="e.g. 100, 50" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item name={['electrical', 'secondaryRatios']} label="Ratio: secondary (A)" {...flag('electrical.secondaryRatios')}>
                    <Select mode="tags" tokenSeparators={[',']} open={false} suffixIcon={null} placeholder="e.g. 1, 5" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item name={['electrical', 'ratedVoltage']} label="Rated voltage" {...flag('electrical.ratedVoltage')}>
                    <Input maxLength={60} />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item name={['spec', 'bil']} label="Insulation level (BIL)" {...flag('spec.bil')}>
                    <Input maxLength={60} />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item name={['spec', 'frequencyHz']} label="Frequency" {...flag('spec.frequencyHz')}>
                    <InputNumber min={1} max={1000} style={{ width: '100%' }} suffix="Hz" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item name={['spec', 'stc']} label="STC" {...flag('spec.stc')}>
                    <Input maxLength={60} />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item name={['spec', 'referenceStandard']} label="Reference standard" {...flag('spec.referenceStandard')}>
                    <Input maxLength={80} />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item name={['spec', 'insulationClass']} label="Insulation class" {...flag('spec.insulationClass')}>
                    <Input maxLength={40} />
                  </Form.Item>
                </Col>
              </Row>
            </Card>

            <Card title="Cores" size="small" style={{ marginTop: 16 }}>
              <Flex vertical gap={16}>
                {ti.data.cores.map((_, i) => {
                  const key = `cores.${i}`
                  const correction = flagged.get(key)
                  const note = correction ? `${correction.message}${correction.suggested ? ` Correct value: ${correction.suggested}` : ''}` : null
                  const error = coreErrors[key]
                  return (
                    <Card
                      key={key}
                      type="inner"
                      size="small"
                      title={`Core ${i + 1}`}
                      styles={{ body: { paddingBottom: 0 } }}
                      style={note || error ? { borderColor: error ? '#ff4d4f' : '#faad14' } : undefined}
                    >
                      {error ? <Alert type="error" showIcon message={error} style={{ marginBottom: 12 }} /> : null}
                      {note ? <Alert type="warning" showIcon message={`Checker: ${note}`} style={{ marginBottom: 12 }} /> : null}
                      <Row gutter={12}>
                        <Col xs={12} md={6}>
                          <Form.Item name={['cores', i, 'ratio']} label="Ratio">
                            <Input maxLength={60} />
                          </Form.Item>
                        </Col>
                        <Col xs={12} md={6}>
                          <Form.Item name={['cores', i, 'burdenVa']} label="Burden (VA)">
                            <InputNumber min={0} style={{ width: '100%' }} />
                          </Form.Item>
                        </Col>
                        <Col xs={12} md={6}>
                          <Form.Item name={['cores', i, 'accuracyClass']} label="Class">
                            <Input maxLength={30} />
                          </Form.Item>
                        </Col>
                        <Col xs={12} md={6}>
                          <Form.Item name={['cores', i, 'isf']} label="ISF">
                            <Input maxLength={30} />
                          </Form.Item>
                        </Col>
                        <Col xs={12} md={6}>
                          <Form.Item name={['cores', i, 'kneePointVoltage']} label="Knee point (V)">
                            <InputNumber min={0} style={{ width: '100%' }} />
                          </Form.Item>
                        </Col>
                        <Col xs={12} md={6}>
                          <Form.Item name={['cores', i, 'maxRct']} label="Max Rct (Ω)">
                            <InputNumber min={0} style={{ width: '100%' }} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                          <Form.Item name={['cores', i, 'maxExcitationCurrent']} label="Max excitation current">
                            <Input maxLength={60} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={8}>
                          <Form.Item name={['cores', i, 'secConnection']} label="Secondary connection">
                            <Input maxLength={60} />
                          </Form.Item>
                        </Col>
                        <Col xs={12} md={8}>
                          <Form.Item name={['cores', i, 'wireLengthMm']} label="Wire length (mm)">
                            <InputNumber min={0} style={{ width: '100%' }} />
                          </Form.Item>
                        </Col>
                        <Col xs={12} md={8}>
                          <Form.Item name={['cores', i, 'wireColour']} label="Wire colour">
                            <Input maxLength={40} />
                          </Form.Item>
                        </Col>
                      </Row>
                    </Card>
                  )
                })}
              </Flex>
            </Card>

            <Card title="Additional details" size="small" style={{ marginTop: 16 }}>
              <Row gutter={16}>
                <Col xs={24} md={8}>
                  <Form.Item name={['spec', 'secondaryTerminal']} label="Secondary terminal" {...flag('spec.secondaryTerminal')}>
                    <Input maxLength={80} />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item name={['spec', 'dimensions']} label="Dimensions" {...flag('spec.dimensions')}>
                    <Input maxLength={80} />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item name={['spec', 'gaDrawing']} label="GA drawing" {...flag('spec.gaDrawing')}>
                    <Input maxLength={80} />
                  </Form.Item>
                </Col>
                <Col xs={24}>
                  <Form.Item name="note" label="Notes" {...flag('note')}>
                    <Input.TextArea rows={3} maxLength={1000} showCount />
                  </Form.Item>
                </Col>
              </Row>
            </Card>
          </Form>
          </ConfigProvider>
        </Col>
      </Row>

      <Card size="small" style={{ position: 'sticky', bottom: 0, zIndex: 5 }}>
        <Flex justify="space-between" align="center" gap={12} wrap>
          <Typography.Text type="secondary">
            {editable
              ? 'Save a draft any time. Send for checking when every core is filled in.'
              : canReview && ownTi && ti.status === 'pending_check'
                ? 'You prepared this TI, so someone else must check it.'
                : canReview && ti.status === 'pending_check' && !prepared
                  ? 'This TI has not been prepared yet.'
                  : ' '}
          </Typography.Text>
          <Space wrap>
            {editable ? (
              <>
                <Button icon={<SaveOutlined />} onClick={() => save(false)} loading={pending}>
                  Save draft
                </Button>
                <Button type="primary" icon={<SendOutlined />} onClick={() => save(true)} loading={pending}>
                  Send for checking
                </Button>
              </>
            ) : null}
            {canReview && ti.status === 'pending_check' ? (
              <>
                <Button danger icon={<CloseOutlined />} disabled={!canCheckThis} onClick={() => setRejecting(true)}>
                  Send back
                </Button>
                <Button type="primary" icon={<CheckOutlined />} disabled={!canCheckThis} onClick={approve}>
                  Check TI
                </Button>
              </>
            ) : null}
            {isAdmin && locked ? (
              <Button icon={<UndoOutlined />} onClick={() => setReopening(true)}>
                Reopen
              </Button>
            ) : null}
          </Space>
        </Flex>
      </Card>

      <Modal
        open={rejecting}
        title={`Send back ${ti.tiNumber}`}
        okText="Send back"
        okButtonProps={{ danger: true, loading: pending }}
        onOk={submitReject}
        onCancel={() => setRejecting(false)}
        destroyOnHidden
        width={560}
      >
        <Flex vertical gap={12}>
          <Typography.Text type="secondary">
            Pick each field that needs correcting and enter the right value. The preparer sees your note and value next to that field and can apply it with one click.
          </Typography.Text>
          {corrections.map((c, i) => (
            <Card key={i} size="small" styles={{ body: { padding: 12 } }}>
              <Flex vertical gap={8}>
                <Flex gap={8}>
                  <Select
                    style={{ flex: 1 }}
                    placeholder="Field to correct"
                    value={c.field || undefined}
                    options={correctionFields.map((f) => ({ ...f, disabled: corrections.some((o, j) => j !== i && o.field === f.value) }))}
                    onChange={(field) => setCorrections((list) => list.map((x, j) => (j === i ? { ...x, field } : x)))}
                  />
                  {corrections.length > 1 ? (
                    <Button aria-label="Remove correction" icon={<CloseOutlined />} onClick={() => setCorrections((list) => list.filter((_, j) => j !== i))} />
                  ) : null}
                </Flex>
                {c.field ? (
                  <Typography.Text type="secondary">
                    Currently: <Typography.Text strong>{currentValue(c.field) || 'empty'}</Typography.Text>
                  </Typography.Text>
                ) : null}
                <Input
                  placeholder="What is wrong?"
                  maxLength={300}
                  value={c.message}
                  onChange={(e) => setCorrections((list) => list.map((x, j) => (j === i ? { ...x, message: e.target.value } : x)))}
                />
                {c.field && !c.field.startsWith('cores.') ? (
                  <Input
                    placeholder="Correct value (optional)"
                    maxLength={120}
                    value={c.suggested ?? ''}
                    onChange={(e) => setCorrections((list) => list.map((x, j) => (j === i ? { ...x, suggested: e.target.value } : x)))}
                  />
                ) : null}
                {c.field.startsWith('cores.') ? (
                  <Input
                    placeholder="Correct values, e.g. ratio 100/1, class 5P20 (optional)"
                    maxLength={120}
                    value={c.suggested ?? ''}
                    onChange={(e) => setCorrections((list) => list.map((x, j) => (j === i ? { ...x, suggested: e.target.value } : x)))}
                  />
                ) : null}
              </Flex>
            </Card>
          ))}
          <Button type="dashed" onClick={() => setCorrections((list) => [...list, { field: '', message: '', suggested: '' }])}>
            Add another field
          </Button>
          <Input.TextArea rows={2} maxLength={500} placeholder="General note (optional)" value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} />
        </Flex>
      </Modal>

      <Modal
        open={reopening}
        title={`Reopen ${ti.tiNumber}`}
        okText="Reopen"
        okButtonProps={{ loading: pending, disabled: !reopenReason.trim() }}
        onOk={submitReopen}
        onCancel={() => setReopening(false)}
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary">Reopening unlocks the TI as revision {ti.revision + 1} and returns it for checking.</Typography.Paragraph>
        <Input.TextArea rows={3} maxLength={300} placeholder="Reason for reopening" value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} />
      </Modal>
    </Flex>
  )
}
