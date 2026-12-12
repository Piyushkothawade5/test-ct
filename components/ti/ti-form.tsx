'use client'

import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Alert, App, Button, Card, Col, Descriptions, Flex, Form, Input, InputNumber, Modal, Row, Select, Space, Steps, Typography } from 'antd'
import { CheckOutlined, CloseOutlined, LeftOutlined, LockOutlined, RightOutlined, SaveOutlined, SendOutlined, UndoOutlined } from '@ant-design/icons'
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
  const [corrections, setCorrections] = useState<TiCorrection[]>([{ field: '', message: '' }])
  const [rejectNote, setRejectNote] = useState('')
  const [reopenReason, setReopenReason] = useState('')

  const locked = ti.status === 'checked'
  const editable = canEdit && !locked
  const prepared = ti.preparedBy != null
  const ownTi = ti.createdById === userId || ti.preparedBy?.id === userId
  const flagged = useMemo(() => new Map(ti.corrections.map((c) => [c.field, c.message])), [ti.corrections])
  const { order, item } = ti.data

  const suffix = `?from=${from}`
  const go = (id: number | null) => router.push(id ? `/ti/view/${id}${suffix}` : `/ti/${from === 'register' ? '' : from}`)

  const flag = (field: string) => {
    const text = flagged.get(field)
    return text ? { validateStatus: 'warning' as const, help: `Checker: ${text}` } : {}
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
          <Space>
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
                  const note = flagged.get(key)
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
          <Typography.Text type="secondary">Pick the fields that need correcting. The preparer sees each note next to its field.</Typography.Text>
          {corrections.map((c, i) => (
            <Flex key={i} gap={8}>
              <Select
                style={{ width: 190 }}
                placeholder="Field"
                value={c.field || undefined}
                options={correctionFields.map((f) => ({ ...f, disabled: corrections.some((o, j) => j !== i && o.field === f.value) }))}
                onChange={(field) => setCorrections((list) => list.map((x, j) => (j === i ? { ...x, field } : x)))}
              />
              <Input
                placeholder="What needs to change?"
                maxLength={300}
                value={c.message}
                onChange={(e) => setCorrections((list) => list.map((x, j) => (j === i ? { ...x, message: e.target.value } : x)))}
              />
              {corrections.length > 1 ? (
                <Button aria-label="Remove correction" icon={<CloseOutlined />} onClick={() => setCorrections((list) => list.filter((_, j) => j !== i))} />
              ) : null}
            </Flex>
          ))}
          <Button type="dashed" onClick={() => setCorrections((list) => [...list, { field: '', message: '' }])}>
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
