import 'server-only'
import { headers } from 'next/headers'
import { eq } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { user } from '@/lib/db/schema'
import { toRole, type Role } from '@/lib/nav'

export const ITEM_VIEW_ROLES: Role[] = ['user', 'checker', 'admin']
export const ITEM_EDIT_ROLES: Role[] = ['user', 'admin']

export type ItemActor = { userId: string; role: Role; canEdit: boolean }

/** Resolves the signed-in user from fresh account state; returns null when not allowed. */
export async function getItemActor(mode: 'view' | 'edit'): Promise<ItemActor | null> {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return null

  const [record] = await db
    .select({ role: user.role, active: user.active })
    .from(user)
    .where(eq(user.id, session.user.id))
    .limit(1)
  if (!record?.active) return null

  const role = toRole(record.role)
  const canEdit = ITEM_EDIT_ROLES.includes(role)
  const allowed = mode === 'edit' ? canEdit : ITEM_VIEW_ROLES.includes(role)
  return allowed ? { userId: session.user.id, role, canEdit } : null
}
