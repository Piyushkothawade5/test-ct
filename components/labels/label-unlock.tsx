'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, App, Button, Card, Flex, Form, Input, InputNumber, Modal, Select, Tag, Typography } from 'antd'
import { UnlockOutlined } from '@ant-design/icons'
import { cancelLabelUnlockAction, requestLabelUnlockAction } from '@/app/actions/label-print'

export type UnlockRequestInfo = {
  id: number
  status: 'pending' | 'approved' | 'rejected' | 'used'
  fromSerial: string
  toSerial: string
  serialCount: number
  copies: number
  reason: string
  decisionNote: string | null
  mine: boolean
}

type Props = {
  tiId: number
  locked: boolean
  printedSerials: { serial: string; printCount: number }[]
  request: UnlockRequestInfo | null
  busy: boolean
  canPrint: boolean
  onReprint: (unlockId: number) => void
}

type FormValues = { fromSerial: string; toSerial: string; copies: number; reason: string }

export function LabelUnlock({ tiId, locked, printedSerials, request, busy, canPrint, onReprint }: Props) {
  const router = useRouter()
  const { message } = App.useApp()
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm<FormValues>()
  const options = printedSerials.map((s) => ({ value: s.serial, label: `${s.serial}  (printed ${s.printCount}×)` }))
  const openRequest = request && (request.status === 'pending' || request.status === 'approved') ? request : null

  const submit = async (values: FormValues) => {
    setSaving(true)
    const result = await requestLabelUnlockAction({ tiId, ...values })
    setSaving(false)
    if (!result.ok) return message.error(result.error)
    message.success('Unlock request sent to the administrators.')
    setOpen(false)
    form.resetFields()
    router.refresh()
  }

  const withdraw = async () => {
    if (!openRequest) return
    const result = await cancelLabelUnlockAction(openRequest.id)
    if (!result.ok) return message.error(result.error)
    message.success('Request withdrawn.')
    router.refresh()
  }

  if (!printedSerials.length) return null

  return (
    <Card size="small" title="Reprint" extra={openRequest ? <Tag color={openRequest.status === 'approved' ? 'green' : 'gold'}>{openRequest.status}</Tag> : null}>
      <Flex vertical gap={12}>
        {locked && !openRequest ? (
          <Alert type="warning" showIcon title="All serials are printed" description="Printing is locked for this TI. Ask an administrator to unlock a reprint." />
        ) : null}

        {openRequest?.status === 'pending' ? (
          <Typography.Text>
            Waiting for an administrator to approve the reprint of <b>{openRequest.fromSerial}</b> to <b>{openRequest.toSerial}</b> ({openRequest.serialCount} × {openRequest.copies}).
          </Typography.Text>
        ) : null}

        {openRequest?.status === 'approved' ? (
          <>
            <Typography.Text>
              Approved: reprint <b>{openRequest.fromSerial}</b> to <b>{openRequest.toSerial}</b>, {openRequest.copies} cop{openRequest.copies === 1 ? 'y' : 'ies'} each ({openRequest.serialCount * openRequest.copies} labels). Usable once.
            </Typography.Text>
            {openRequest.mine ? (
              <Button type="primary" icon={<UnlockOutlined />} loading={busy} disabled={!canPrint} onClick={() => onReprint(openRequest.id)}>
                Print approved reprint
              </Button>
            ) : (
              <Typography.Text type="secondary">Only the person who asked for it can print this reprint.</Typography.Text>
            )}
          </>
        ) : null}

        {request?.status === 'rejected' && request.decisionNote ? (
          <Alert type="error" showIcon title="Last request was rejected" description={request.decisionNote} />
        ) : null}

        {openRequest ? (
          openRequest.mine ? (
            <Button onClick={withdraw}>Withdraw request</Button>
          ) : null
        ) : (
          <Button icon={<UnlockOutlined />} onClick={() => setOpen(true)}>
            Request unlock
          </Button>
        )}
      </Flex>

      <Modal
        title="Request reprint unlock"
        open={open}
        onCancel={() => setOpen(false)}
        okText="Send request"
        confirmLoading={saving}
        onOk={() => form.submit()}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={submit}
          initialValues={{ fromSerial: printedSerials[0]?.serial, toSerial: printedSerials.at(-1)?.serial, copies: 1, reason: '' }}
        >
          <Flex gap={12}>
            <Form.Item name="fromSerial" label="From serial" rules={[{ required: true }]} style={{ flex: 1 }}>
              <Select showSearch options={options} />
            </Form.Item>
            <Form.Item name="toSerial" label="To serial" rules={[{ required: true }]} style={{ flex: 1 }}>
              <Select showSearch options={options} />
            </Form.Item>
          </Flex>
          <Form.Item name="copies" label="Copies of each serial" rules={[{ required: true }]}>
            <InputNumber min={1} max={10} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="reason" label="Reason" rules={[{ required: true, min: 5, message: 'Give a reason of at least 5 characters.' }]}>
            <Input.TextArea rows={3} maxLength={500} placeholder="For example: labels damaged during varnishing" />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  )
}
