'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button, Card, Empty, Flex, Input, Segmented, Table, Typography } from 'antd'
import { ArrowRightOutlined, SearchOutlined } from '@ant-design/icons'
import type { TiListRow, TiStatus } from '@/lib/ti/types'
import { TiStatusTag } from './ti-status-tag'

type Mode = 'register' | 'queue' | 'review'

type Props = {
  rows: TiListRow[]
  mode: Mode
}

const emptyText: Record<Mode, { title: string; description: string }> = {
  register: { title: 'No Technical Instructions yet', description: 'A TI is created automatically when a Work Order is saved.' },
  queue: { title: 'Your queue is clear', description: 'New Work Orders will appear here as soon as they are saved.' },
  review: { title: 'Nothing waiting for a check', description: 'TIs sent for checking will appear here.' },
}

export function TiTable({ rows, mode }: Props) {
  const router = useRouter()
  const [term, setTerm] = useState('')
  const [status, setStatus] = useState<'all' | TiStatus>('all')

  const filtered = useMemo(() => {
    const needle = term.trim().toLowerCase()
    return rows.filter((r) => {
      if (status !== 'all' && r.status !== status) return false
      if (!needle) return true
      return [r.tiNumber, r.woNumber, r.customer, r.itemCode, r.ctType ?? ''].some((v) => v.toLowerCase().includes(needle))
    })
  }, [rows, term, status])

  const next = mode === 'register' ? null : rows[0]
  const verb = mode === 'review' ? 'Start checking' : 'Start next TI'

  return (
    <Flex vertical gap={16}>
      {next ? (
        <Card size="small">
          <Flex align="center" justify="space-between" gap={16} wrap>
            <div>
              <Typography.Text type="secondary">{mode === 'review' ? 'Oldest waiting for a check' : 'Up next'}</Typography.Text>
              <Typography.Title level={4} style={{ margin: 0 }}>
                {next.tiNumber}
              </Typography.Title>
              <Typography.Text type="secondary">
                {next.customer} · {next.itemCode} · Work Order {next.woNumber} · {rows.length} in this list
              </Typography.Text>
            </div>
            <Link href={`/ti/view/${next.id}?from=${mode}`}>
              <Button type="primary" size="large" icon={<ArrowRightOutlined />} iconPlacement="end">
                {verb}
              </Button>
            </Link>
          </Flex>
        </Card>
      ) : null}

      <Card>
        <Flex gap={12} wrap style={{ marginBottom: 16 }} justify="space-between">
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Search TI number, Work Order, customer or item code"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            style={{ maxWidth: 380 }}
            aria-label="Search Technical Instructions"
          />
          {mode === 'register' ? (
            <Segmented
              value={status}
              onChange={(v) => setStatus(v as 'all' | TiStatus)}
              options={[
                { label: 'All', value: 'all' },
                { label: 'Pending check', value: 'pending_check' },
                { label: 'Rejected', value: 'rejected' },
                { label: 'Checked', value: 'checked' },
              ]}
            />
          ) : null}
        </Flex>

        <Table<TiListRow>
          rowKey="id"
          dataSource={filtered}
          size="middle"
          scroll={{ x: 'max-content' }}
          pagination={{ pageSize: 20, hideOnSinglePage: true, showSizeChanger: false }}
          locale={{
            emptyText: (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={term || status !== 'all' ? 'No TIs match your search.' : emptyText[mode].title}>
                {!term && status === 'all' ? <Typography.Text type="secondary">{emptyText[mode].description}</Typography.Text> : null}
              </Empty>
            ),
          }}
          onRow={(row) => ({
            onClick: () => router.push(`/ti/view/${row.id}?from=${mode}`),
            style: { cursor: 'pointer' },
          })}
          columns={[
            {
              title: 'TI number',
              dataIndex: 'tiNumber',
              render: (value: string, row) => (
                <Link href={`/ti/view/${row.id}?from=${mode}`} onClick={(e) => e.stopPropagation()}>
                  {value}
                  {row.revision > 0 ? ` · Rev ${row.revision}` : ''}
                </Link>
              ),
            },
            { title: 'Date', dataIndex: 'tiDate' },
            {
              title: 'Work Order',
              dataIndex: 'woNumber',
              render: (value: string, row) => (
                <Link href={`/work-orders?id=${row.workOrderId}`} onClick={(e) => e.stopPropagation()}>
                  {value}
                </Link>
              ),
            },
            { title: 'Customer', dataIndex: 'customer', ellipsis: true },
            { title: 'Item code', dataIndex: 'itemCode' },
            { title: 'CT type', dataIndex: 'ctType', render: (v: string | null) => v ?? '—' },
            { title: 'Qty', dataIndex: 'quantity', align: 'right' },
            {
              title: 'Status',
              dataIndex: 'status',
              render: (value: TiStatus, row) => <TiStatusTag status={value} prepared={row.preparedByName != null} />,
            },
            { title: 'Prepared by', dataIndex: 'preparedByName', render: (v: string | null) => v ?? '—' },
          ]}
        />
      </Card>
    </Flex>
  )
}
