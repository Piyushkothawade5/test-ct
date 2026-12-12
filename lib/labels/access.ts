import 'server-only'
import { headers } from 'next/headers'
import { eq } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { user } from '@/lib/db/schema'
import { findLink, toRole, type Role } from '@/lib/nav'

export type LabelActor = { userId: string; name: string; role: Role }

async function currentActor(): Promise<LabelActor | null> {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return null
  const [record] = await db
    .select({ role: user.role, active: user.active, name: user.name })
    .from(user)
    .where(eq(user.id, session.user.id))
    .limit(1)
  if (!record?.active) return null
  return { userId: session.user.id, name: record.name, role: toRole(record.role) }
}

/** Active users whose role may print labels. */
export async function getLabelUser(): Promise<LabelActor | null> {
  const actor = await currentActor()
  if (!actor || !findLink('/labels')?.roles.includes(actor.role)) return null
  return actor
}

/** Active administrators, who approve label unlock requests. */
export async function getLabelAdmin(): Promise<LabelActor | null> {
  const actor = await currentActor()
  return actor?.role === 'admin' ? actor : null
}
