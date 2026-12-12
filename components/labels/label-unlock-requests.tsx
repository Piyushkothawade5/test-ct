'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { App, Button, Input, Modal, Segmented, Space, Table, Tag, Typography } from 'antd'
import { decideLabelUnlockAction } from '@/app/actions/label-print'

type Row = {
  id: number
  tiId: number
  tiNumber: string | null
  fromSerial: string
  toSerial: string
  serialCount: number
  copies: number
  reason: string
  status: 'pending' | 'approved' | 'rejected' | 'used'
  decisionNote: string | null
  requestedBy: string | null
  decidedBy: string | null
  createdAt: string
}

const STATUS_COLOR: Record<Row['status'], string> = { pending: 'gold', approved: 'green', rejected: 'red', used: 'default' }

export function LabelUnlockRequests({ rows }: { rows: Row[] }) {
  const router = useRouter()
  const { message } = App.useApp()
  const [filter, setFilter] = useState<'pending' | 'all'>('pending')
  const [rejecting, setRejecting] = useState<Row | null>(null)
  const [note, setNote] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)

  const decide = async (id: number, approve: boolean, decisionNote = '') => {
    setBusyId(id)
    const result = await decideLabelUnlockAction({ id, approve, note: decisionNote })
    setBusyId(null)
    if (!result.ok) return message.error(result.error)
    message.success(approve ? 'Reprint approved.' : 'Request rejected.')
    setRejecting(null)
    setNote('')
    router.refresh()
  }

  const data = filter === 'pending' ? rows.filter((r) => r.status === 'pending') : rows

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Segmented
        value={filter}
        onChange={(v) => setFilter(v as 'pending' | 'all')}
        options={[
          { value: 'pending', label: `Pending (${rows.filter((r) => r.status === 'pending').length})` },
          { value: 'all', label: 'All' },
        ]}
      />
      <Table<Row>
        rowKey="id"
        size="middle"
        dataSource={data}
        pagination={{ pageSize: 20 }}
        scroll={{ x: 900 }}
        columns={[
          { title: 'TI', dataIndex: 'tiNumber', render: (v, r) => <Link href={`/label-print?ti=${r.tiId}`}>{v ?? `#${r.tiId}`}</Link> },
          { title: 'Serials', render: (_, r) => (r.fromSerial === r.toSerial ? r.fromSerial : `${r.fromSerial} to ${r.toSerial}`) },
          { title: 'Labels', render: (_, r) => `${r.serialCount} × ${r.copies} = ${r.serialCount * r.copies}` },
          { title: 'Reason', dataIndex: 'reason', render: (v: string) => <Typography.Paragraph style={{ margin: 0, maxWidth: 280 }} ellipsis={{ rows: 2, tooltip: v }}>{v}</Typography.Paragraph> },
          { title: 'Requested by', dataIndex: 'requestedBy', render: (v, r) => <span>{v ?? '—'}<br /><Typography.Text type="secondary">{new Date(r.createdAt).toLocaleString()}</Typography.Text></span> },
          {
            title: 'Status',
            dataIndex: 'status',
            render: (v: Row['status'], r) => (
              <span>
                <Tag color={STATUS_COLOR[v]}>{v}</Tag>
                {r.decidedBy ? <Typography.Text type="secondary"> by {r.decidedBy}</Typography.Text> : null}
                {r.decisionNote ? <div><Typography.Text type="secondary">{r.decisionNote}</Typography.Text></div> : null}
              </span>
            ),
          },
          {
            title: '',
            render: (_, r) =>
              r.status === 'pending' ? (
                <Space>
                  <Button type="primary" size="small" loading={busyId === r.id} onClick={() => decide(r.id, true)}>Approve</Button>
                  <Button danger size="small" onClick={() => setRejecting(r)}>Reject</Button>
                </Space>
              ) : null,
          },
        ]}
      />
      <Modal
        title="Reject unlock request"
        open={!!rejecting}
        onCancel={() => setRejecting(null)}
        okText="Reject"
        okButtonProps={{ danger: true, disabled: !note.trim(), loading: busyId === rejecting?.id }}
        onOk={() => rejecting && decide(rejecting.id, false, note)}
      >
        <Input.TextArea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason for rejecting" aria-label="Reason for rejecting" />
      </Modal>
    </Space>
  )
}
