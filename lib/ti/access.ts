import 'server-only'
import { headers } from 'next/headers'
import { eq } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { user } from '@/lib/db/schema'
import { findLink, toRole, type Role } from '@/lib/nav'

export type TiActor = {
  userId: string
  role: Role
  canView: boolean
  canEdit: boolean
  canReview: boolean
  isAdmin: boolean
}

const roles = (href: string) => findLink(href)?.roles ?? []

/** Roles come from the navigation rules so the sidebar and the server always agree. */
export async function getTiActor(): Promise<TiActor | null> {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return null
  const [record] = await db
    .select({ role: user.role, active: user.active })
    .from(user)
    .where(eq(user.id, session.user.id))
    .limit(1)
  if (!record?.active) return null

  const role = toRole(record.role)
  return {
    userId: session.user.id,
    role,
    canView: roles('/ti').includes(role),
    canEdit: roles('/ti/queue').includes(role),
    canReview: roles('/ti/review').includes(role),
    isAdmin: role === 'admin',
  }
}
