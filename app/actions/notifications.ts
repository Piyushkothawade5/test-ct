'use server'

import { headers } from 'next/headers'
import { and, desc, eq } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { notification } from '@/lib/db/schema'

export type NotificationItem = {
  id: number
  title: string
  body: string | null
  href: string | null
  read: boolean
  createdAt: string
}

async function getUserId() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) throw new Error('Unauthorized')
  return session.user.id
}

export async function listNotifications(): Promise<NotificationItem[]> {
  const userId = await getUserId()
  const rows = await db
    .select()
    .from(notification)
    .where(eq(notification.userId, userId))
    .orderBy(desc(notification.createdAt))
    .limit(30)

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    href: row.href,
    read: row.read,
    createdAt: row.createdAt.toISOString(),
  }))
}

export async function markNotificationRead(id: number) {
  if (!Number.isInteger(id) || id <= 0) throw new Error('Invalid notification')
  const userId = await getUserId()
  await db
    .update(notification)
    .set({ read: true })
    .where(and(eq(notification.id, id), eq(notification.userId, userId)))
}

export async function markAllNotificationsRead() {
  const userId = await getUserId()
  await db
    .update(notification)
    .set({ read: true })
    .where(and(eq(notification.userId, userId), eq(notification.read, false)))
}
