'use client'

import { useTransition } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { FileTextOutlined, PlusOutlined } from '@ant-design/icons'
import { Button, Card, Empty, Input, Select, Space, Table, Tag, type TableColumnsType } from 'antd'
import { ratioLabel } from '@/lib/items/format'
import { itemTypeLabels, type ItemListRow } from '@/lib/items/types'

type Props = {
  rows: ItemListRow[]
  total: number
  page: number
  pageSize: number
  canEdit: boolean
  ctTypes: string[]
  customers: string[]
}

export function ItemList({ rows, total, page, pageSize, canEdit, ctTypes, customers }: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [pending, startTransition] = useTransition()
  const filtered = ['q', 'type', 'ctType', 'customer', 'drawing'].some((k) => searchParams.get(k))

  function setParams(next: Record<string, string | undefined>) {
    const params = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(next)) {
      if (value) params.set(key, value)
      else params.delete(key)
    }
    if (!('page' in next)) params.delete('page')
    startTransition(() => router.push(`${pathname}?${params.toString()}`))
  }

  const columns: TableColumnsType<ItemListRow> = [
    {
      title: 'Our Item Code',
      dataIndex: 'itemCode',
      render: (code: string, row) => (
        <Link href={`/items/${row.id}`} className="font-mono font-medium">
          {code}
        </Link>
      ),
    },
    {
      title: 'Item Code Type',
      dataIndex: 'itemType',
      render: (type: ItemListRow['itemType']) => (
        <Tag color={type === 'CT' ? 'geekblue' : 'orange'} title={itemTypeLabels[type]}>
          {type}
        </Tag>
      ),
    },
    { title: 'CT Type', dataIndex: 'ctType', render: (v) => v ?? '—' },
    { title: 'Customer Part Code', dataIndex: 'customerPartCode', render: (v) => v ?? '—' },
    { title: 'Default Customer', dataIndex: 'defaultCustomer', ellipsis: true, render: (v) => v ?? '—' },
    {
      title: 'Ratio',
      key: 'ratio',
      render: (_, row) => ratioLabel(row.primaryRatios, row.secondaryRatios) ?? '—',
    },
    {
      title: 'Drawing',
      dataIndex: 'hasDrawing',
      align: 'center',
      render: (has: boolean, row) =>
        has ? (
          <a href={`/api/items/${row.id}/drawing`} target="_blank" rel="noreferrer" aria-label={`Open drawing for ${row.itemCode}`}>
            <FileTextOutlined />
          </a>
        ) : (
          <span aria-label="No drawing">—</span>
        ),
    },
    {
      title: <span className="sr-only">Actions</span>,
      key: 'actions',
      align: 'right',
      render: (_, row) => (
        <Space size={0}>
          <Link href={`/items/${row.id}`}>
            <Button type="link" size="small">
              View
            </Button>
          </Link>
          {canEdit && (
            <Link href={`/items/${row.id}/edit`}>
              <Button type="link" size="small">
                Edit
              </Button>
            </Link>
          )}
        </Space>
      ),
    },
  ]

  return (
    <Card styles={{ body: { padding: 0 } }}>
      <div className="flex flex-wrap gap-3 border-b border-gray-3 p-4">
        <Input.Search
          key={searchParams.get('q') ?? ''}
          defaultValue={searchParams.get('q') ?? ''}
          placeholder="Search item code, part code or customer"
          aria-label="Search items"
          allowClear
          onSearch={(q) => setParams({ q: q.trim() || undefined })}
          className="w-full md:w-80"
        />
        <Select
          aria-label="Filter by item code type"
          placeholder="Item code type"
          allowClear
          value={searchParams.get('type') ?? undefined}
          onChange={(v) => setParams({ type: v })}
          options={[
            { value: 'CT', label: 'CT' },
            { value: 'VT', label: 'VT' },
          ]}
          className="w-36"
        />
        <Select
          aria-label="Filter by CT type"
          placeholder="CT type"
          allowClear
          value={searchParams.get('ctType') ?? undefined}
          onChange={(v) => setParams({ ctType: v })}
          options={ctTypes.map((v) => ({ value: v, label: v }))}
          className="w-44"
        />
        <Select
          aria-label="Filter by customer"
          placeholder="Customer"
          allowClear
          showSearch
          value={searchParams.get('customer') ?? undefined}
          onChange={(v) => setParams({ customer: v })}
          options={customers.map((v) => ({ value: v, label: v }))}
          className="w-48"
        />
        <Select
          aria-label="Filter by drawing"
          placeholder="Drawing"
          allowClear
          value={searchParams.get('drawing') ?? undefined}
          onChange={(v) => setParams({ drawing: v })}
          options={[
            { value: 'with', label: 'With drawing' },
            { value: 'without', label: 'Without drawing' },
          ]}
          className="w-40"
        />
      </div>
      <Table<ItemListRow>
        rowKey="id"
        columns={columns}
        dataSource={rows}
        loading={pending}
        scroll={{ x: 900 }}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: false,
          showTotal: (t) => `${t} item${t === 1 ? '' : 's'}`,
          onChange: (p) => setParams({ page: p > 1 ? String(p) : undefined }),
          className: '!px-4',
        }}
        locale={{
          emptyText: (
            <Empty
              description={filtered ? 'No items match these filters' : 'No items yet'}
              className="!my-8"
            >
              {filtered ? (
                <Button onClick={() => startTransition(() => router.push(pathname))}>Clear filters</Button>
              ) : (
                canEdit && (
                  <Link href="/items/new">
                    <Button type="primary" icon={<PlusOutlined />}>
                      Add item
                    </Button>
                  </Link>
                )
              )}
            </Empty>
          ),
        }}
      />
    </Card>
  )
}
