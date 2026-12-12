'use client'

import Link from 'next/link'
import { Button, Card, Result } from 'antd'

export function NoAccess({ title = 'No access' }: { title?: string }) {
  return (
    <Card>
      <Result
        status="403"
        title={title}
        subTitle="Your role doesn't have permission to open this screen."
        extra={
          <Link href="/">
            <Button type="primary">Back to home</Button>
          </Link>
        }
      />
    </Card>
  )
}
