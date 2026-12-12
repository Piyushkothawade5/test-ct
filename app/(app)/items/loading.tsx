'use client'

import { Card, Skeleton } from 'antd'

export default function ItemsLoading() {
  return (
    <div className="flex w-full flex-col gap-6" aria-busy="true" aria-label="Loading items">
      <Skeleton.Input active size="large" />
      <Card>
        <Skeleton active paragraph={{ rows: 8 }} />
      </Card>
    </div>
  )
}
