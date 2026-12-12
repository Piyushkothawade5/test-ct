'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { Badge, Button, Empty, Popover, Spin, Typography, theme } from 'antd'
import { BellOutlined } from '@ant-design/icons'
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
} from '@/app/actions/notifications'

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

function timeAgo(iso: string) {
  const seconds = Math.round((new Date(iso).getTime() - Date.now()) / 1000)
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ]
  for (const [unit, size] of steps) {
    if (Math.abs(seconds) >= size) return relative.format(Math.round(seconds / size), unit)
  }
  return 'just now'
}

export function NotificationBell() {
  const router = useRouter()
  const { token } = theme.useToken()
  const [open, setOpen] = useState(false)
  const { data, isLoading, mutate } = useSWR('notifications', () => listNotifications(), {
    refreshInterval: 60_000,
  })

  const items = data ?? []
  const unread = items.filter((item) => !item.read).length

  async function handleOpen(item: NotificationItem) {
    if (!item.read) {
      mutate(
        items.map((n) => (n.id === item.id ? { ...n, read: true } : n)),
        { revalidate: false },
      )
      await markNotificationRead(item.id)
    }
    if (item.href) {
      setOpen(false)
      router.push(item.href)
    }
  }

  async function handleMarkAll() {
    mutate(
      items.map((n) => ({ ...n, read: true })),
      { revalidate: false },
    )
    await markAllNotificationsRead()
    mutate()
  }

  const content = (
    <div style={{ width: 340, maxWidth: 'calc(100vw - 32px)' }}>
      <div
        className="flex items-center justify-between"
        style={{ paddingBlock: 8, borderBottom: `1px solid ${token.colorSplit}` }}
      >
        <Typography.Text strong>Notifications</Typography.Text>
        <Button type="link" size="small" onClick={handleMarkAll} disabled={unread === 0}>
          Mark all as read
        </Button>
      </div>
      {isLoading ? (
        <div className="flex justify-center py-8">
          <Spin />
        </div>
      ) : items.length === 0 ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="You're all caught up"
          style={{ paddingBlock: 24 }}
        />
      ) : (
        <ul style={{ maxHeight: 380, overflowY: 'auto', margin: 0, padding: 0, listStyle: 'none' }}>
          {items.map((item) => (
            <li key={item.id} style={{ borderBottom: `1px solid ${token.colorSplit}` }}>
              <button
                type="button"
                onClick={() => handleOpen(item)}
                className="flex w-full flex-col gap-1 text-left"
                style={{
                  cursor: 'pointer',
                  border: 0,
                  padding: '10px 8px',
                  background: item.read ? 'transparent' : token.colorPrimaryBg,
                  font: 'inherit',
                }}
              >
                <span className="flex items-center gap-2" style={{ color: token.colorText }}>
                  {!item.read && <Badge status="processing" />}
                  <span className={item.read ? undefined : 'font-medium'}>{item.title}</span>
                </span>
                {item.body && (
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                    {item.body}
                  </Typography.Text>
                )}
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {timeAgo(item.createdAt)}
                </Typography.Text>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )

  return (
    <Popover
      content={content}
      trigger="click"
      placement="bottomRight"
      open={open}
      onOpenChange={setOpen}
      arrow={false}
    >
      <Button
        type="text"
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        icon={
          <Badge count={unread} size="small" offset={[2, -2]}>
            <BellOutlined style={{ fontSize: 18, color: token.colorTextLightSolid }} />
          </Badge>
        }
      />
    </Popover>
  )
}
