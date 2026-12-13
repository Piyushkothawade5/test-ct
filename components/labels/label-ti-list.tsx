'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button, Input, Space, Table, Tag } from 'antd'
import { PrinterOutlined, UnlockOutlined } from '@ant-design/icons'
import { LabelUnlock, type UnlockRequestInfo } from './label-unlock'

export type LabelTiRow = {
  id: number
  tiNumber: string
  itemCode: string
  total: number
  used: number
  printedSerials: { serial: string; printCount: number }[]
  request: UnlockRequestInfo | null
}

export function LabelTiList({ rows }: { rows: LabelTiRow[] }) {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState<number[]>([])
  const term = search.trim().toLowerCase()
  const data = term ? rows.filter((r) => r.tiNumber.toLowerCase().includes(term) || r.itemCode.toLowerCase().includes(term)) : rows

  const toggle = (id: number) => setExpanded((keys) => (keys.includes(id) ? keys.filter((k) => k !== id) : [...keys, id]))

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Input.Search allowClear placeholder="Search TI or item code" value={search} onChange={(e) => setSearch(e.target.value)} style={{ maxWidth: 360 }} aria-label="Search TI or item code" />
      <Table<LabelTiRow>
        rowKey="id"
        size="middle"
        dataSource={data}
        pagination={{ pageSize: 20 }}
        scroll={{ x: 760 }}
        expandable={{
          expandedRowKeys: expanded,
          showExpandColumn: false,
          rowExpandable: (r) => r.printedSerials.length > 0,
          expandedRowRender: (r) => (
            <div style={{ maxWidth: 520 }}>
              <LabelUnlock
                tiId={r.id}
                locked={r.used >= r.total}
                printedSerials={r.printedSerials}
                request={r.request}
                busy={false}
                canPrint
                onReprint={() => router.push(`/label-print?ti=${r.id}`)}
              />
            </div>
          ),
        }}
        columns={[
          { title: 'TI', dataIndex: 'tiNumber' },
          { title: 'Item code', dataIndex: 'itemCode' },
          {
            title: 'Printed',
            render: (_, r) => (
              <Space size={8}>
                <span>
                  {r.used} / {r.total}
                </span>
                {r.used >= r.total ? <Tag color="red">Locked</Tag> : r.used > 0 ? <Tag color="blue">Partial</Tag> : <Tag>Not printed</Tag>}
                {r.request ? <Tag color={r.request.status === 'approved' ? 'green' : r.request.status === 'pending' ? 'gold' : 'default'}>unlock {r.request.status}</Tag> : null}
              </Space>
            ),
          },
          {
            title: '',
            align: 'right',
            render: (_, r) => (
              <Space>
                <Link href={`/label-print?ti=${r.id}`}>
                  <Button size="small" type="primary" icon={<PrinterOutlined />}>
                    Print
                  </Button>
                </Link>
                <Button size="small" icon={<UnlockOutlined />} disabled={!r.printedSerials.length} onClick={() => toggle(r.id)}>
                  Unlock
                </Button>
              </Space>
            ),
          },
        ]}
      />
    </Space>
  )
}
