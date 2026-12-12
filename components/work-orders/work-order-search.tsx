'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Empty, Input, List, Modal, Spin, Tag } from 'antd'
import { searchWorkOrdersAction } from '@/app/actions/work-orders'
import type { WorkOrderRow } from '@/lib/work-orders/types'

export function WorkOrderSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter()
  const [term, setTerm] = useState('')
  const [rows, setRows] = useState<WorkOrderRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const run = (value: string) => {
    setLoading(true)
    searchWorkOrdersAction(value).then((result) => {
      setLoading(false)
      if (result.ok) {
        setRows(result.data)
        setError(null)
      } else {
        setError(result.error)
      }
    })
  }

  useEffect(() => {
    if (open) run('')
  }, [open])

  return (
    <Modal open={open} onCancel={onClose} footer={null} title="Search Work Orders" destroyOnHidden width={640}>
      <Input.Search
        autoFocus
        allowClear
        placeholder="TI number, Work Order, customer, PO or item code"
        value={term}
        onChange={(e) => {
          setTerm(e.target.value)
          if (timer.current) clearTimeout(timer.current)
          timer.current = setTimeout(() => run(e.target.value), 250)
        }}
        onSearch={run}
      />
      <div className="mt-3 max-h-96 overflow-auto">
        <Spin spinning={loading}>
          {error ? (
            <Empty description={error} />
          ) : (
            <List
              locale={{ emptyText: <Empty description="No Work Orders match" /> }}
              dataSource={rows}
              renderItem={(r) => (
                <List.Item
                  className="cursor-pointer"
                  onClick={() => {
                    onClose()
                    router.push(`/work-orders?id=${r.id}`)
                  }}
                >
                  <List.Item.Meta
                    title={
                      <span className="flex items-center gap-2">
                        {r.tiNumber}
                        {r.tiChecked && <Tag color="green">TI checked</Tag>}
                      </span>
                    }
                    description={`${r.woNumber} · ${r.customer} · ${r.itemCode} · Qty ${r.quantity}`}
                  />
                </List.Item>
              )}
            />
          )}
        </Spin>
      </div>
    </Modal>
  )
}
