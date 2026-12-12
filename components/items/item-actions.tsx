'use client'

import Link from 'next/link'
import { Button } from 'antd'
import { EditOutlined, PlusOutlined } from '@ant-design/icons'

export function AddItemButton() {
  return (
    <Link href="/items/new">
      <Button type="primary" icon={<PlusOutlined />}>
        Add item
      </Button>
    </Link>
  )
}

export function EditItemButton({ id }: { id: number }) {
  return (
    <Link href={`/items/${id}/edit`}>
      <Button type="primary" icon={<EditOutlined />}>
        Edit
      </Button>
    </Link>
  )
}
