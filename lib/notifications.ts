import 'server-only'
import { db } from '@/lib/db'
import { notification } from '@/lib/db/schema'

type NotifyInput = { title: string; body?: string; href?: string }

export async function notify(userId: string, input: NotifyInput) {
  await db.insert(notification).values({
    userId,
    title: input.title.slice(0, 200),
    body: input.body?.slice(0, 1000) ?? null,
    href: input.href?.startsWith('/') ? input.href : null,
  })
}
