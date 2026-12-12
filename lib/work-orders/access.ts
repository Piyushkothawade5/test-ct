import 'server-only'
import { headers } from 'next/headers'
import { eq } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { user } from '@/lib/db/schema'
import { findLink, toRole, type Role } from '@/lib/nav'

export type WorkOrderActor = { userId: string; role: Role; canEdit: boolean }

const roles = (key: string) => findLink(key)?.roles ?? []

/** Roles come from the navigation rules so the sidebar and the server always agree. */
export const WORK_ORDER_VIEW_ROLES = roles('/work-orders/grid')
export const WORK_ORDER_EDIT_ROLES = roles('/work-orders')

export async function getWorkOrderActor(mode: 'view' | 'edit'): Promise<WorkOrderActor | null> {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return null

  const [record] = await db
    .select({ role: user.role, active: user.active })
    .from(user)
    .where(eq(user.id, session.user.id))
    .limit(1)
  if (!record?.active) return null

  const role = toRole(record.role)
  const canEdit = WORK_ORDER_EDIT_ROLES.includes(role)
  const allowed = mode === 'edit' ? canEdit : WORK_ORDER_VIEW_ROLES.includes(role) || canEdit
  return allowed ? { userId: session.user.id, role, canEdit } : null
}
