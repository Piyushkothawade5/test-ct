import 'server-only'
import { randomUUID } from 'node:crypto'
import { headers } from 'next/headers'
import { and, asc, eq, ne, sql } from 'drizzle-orm'
import { hashPassword } from 'better-auth/crypto'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { account, session, user } from '@/lib/db/schema'
import { findLink, toRole, type Role } from '@/lib/nav'

export const USER_ROLES: Role[] = ['viewer', 'user', 'checker', 'admin']
export const USER_ADMIN_ROLES: Role[] = findLink('/admin/users')?.roles ?? ['admin']

export type UserRow = {
  id: string
  name: string
  email: string
  initials: string | null
  role: Role
  active: boolean
  createdAt: string
}

export type UserInput = {
  name: string
  email: string
  initials: string
  role: string
  active: boolean
  password?: string
}

export type UserResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string }

export type UserAdmin = { userId: string }

export async function getUserAdmin(): Promise<UserAdmin | null> {
  const current = await auth.api.getSession({ headers: await headers() })
  if (!current?.user) return null
  const [record] = await db
    .select({ role: user.role, active: user.active })
    .from(user)
    .where(eq(user.id, current.user.id))
    .limit(1)
  if (!record?.active || !USER_ADMIN_ROLES.includes(toRole(record.role))) return null
  return { userId: current.user.id }
}

const toRow = (r: typeof user.$inferSelect): UserRow => ({
  id: r.id,
  name: r.name,
  email: r.email,
  initials: r.initials,
  role: toRole(r.role),
  active: r.active,
  createdAt: r.createdAt.toISOString(),
})

export async function listUsers(): Promise<UserRow[]> {
  const rows = await db.select().from(user).orderBy(asc(user.name))
  return rows.map(toRow)
}

type Clean = { name: string; email: string; initials: string | null; role: Role; active: boolean }

function clean(input: UserInput): UserResult<Clean> {
  const name = String(input.name ?? '').trim()
  const email = String(input.email ?? '').trim().toLowerCase()
  const initials = String(input.initials ?? '').trim().toUpperCase()
  if (!name || name.length > 100) return { ok: false, error: 'Enter a name of up to 100 characters.' }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return { ok: false, error: 'Enter a valid email address.' }
  if (initials && !/^[A-Z]{1,5}$/.test(initials)) return { ok: false, error: 'Initials must be 1 to 5 letters.' }
  if (!USER_ROLES.includes(input.role as Role)) return { ok: false, error: 'Choose a valid role.' }
  return { ok: true, data: { name, email, initials: initials || null, role: input.role as Role, active: Boolean(input.active) } }
}

function checkPassword(password: unknown): string | null {
  if (typeof password !== 'string' || password.length < 8) return 'Password must be at least 8 characters.'
  if (password.length > 128) return 'Password must be 128 characters or fewer.'
  return null
}

async function duplicateError(email: string, initials: string | null, exceptId?: string): Promise<string | null> {
  const emailClash = await db
    .select({ id: user.id })
    .from(user)
    .where(exceptId ? and(eq(user.email, email), ne(user.id, exceptId)) : eq(user.email, email))
    .limit(1)
  if (emailClash.length) return 'A user with this email already exists.'
  if (initials) {
    const initialsClash = await db
      .select({ id: user.id })
      .from(user)
      .where(
        exceptId
          ? and(sql`upper(${user.initials}) = ${initials}`, ne(user.id, exceptId))
          : sql`upper(${user.initials}) = ${initials}`,
      )
      .limit(1)
    if (initialsClash.length) return 'These initials are already used by another user.'
  }
  return null
}

async function otherActiveAdmins(exceptId: string): Promise<number> {
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.role, 'admin'), eq(user.active, true), ne(user.id, exceptId)))
  return rows.length
}

export async function createUser(input: UserInput): Promise<UserResult<UserRow>> {
  const parsed = clean(input)
  if (!parsed.ok) return parsed
  const passwordError = checkPassword(input.password)
  if (passwordError) return { ok: false, error: passwordError }
  const duplicate = await duplicateError(parsed.data.email, parsed.data.initials)
  if (duplicate) return { ok: false, error: duplicate }

  const id = randomUUID()
  const hash = await hashPassword(input.password as string)
  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(user)
      .values({ id, ...parsed.data, emailVerified: true })
      .returning()
    await tx.insert(account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: hash })
    return row
  })
  return { ok: true, data: toRow(created) }
}

export async function updateUser(actorId: string, id: string, input: UserInput): Promise<UserResult<UserRow>> {
  const parsed = clean(input)
  if (!parsed.ok) return parsed
  const [existing] = await db.select().from(user).where(eq(user.id, id)).limit(1)
  if (!existing) return { ok: false, error: 'User not found.' }

  const losesAdmin = existing.role === 'admin' && existing.active && (parsed.data.role !== 'admin' || !parsed.data.active)
  if (losesAdmin) {
    if (id === actorId) return { ok: false, error: 'You cannot remove your own admin access or deactivate yourself.' }
    if ((await otherActiveAdmins(id)) === 0) return { ok: false, error: 'At least one active admin is required.' }
  }
  const duplicate = await duplicateError(parsed.data.email, parsed.data.initials, id)
  if (duplicate) return { ok: false, error: duplicate }

  const [row] = await db
    .update(user)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(user.id, id))
    .returning()
  // A changed role or a deactivation must take effect immediately.
  if (!parsed.data.active || parsed.data.role !== toRole(existing.role)) {
    await db.delete(session).where(eq(session.userId, id))
  }
  return { ok: true, data: toRow(row) }
}

export async function resetUserPassword(id: string, password: string): Promise<UserResult> {
  const passwordError = checkPassword(password)
  if (passwordError) return { ok: false, error: passwordError }
  const [existing] = await db.select({ id: user.id }).from(user).where(eq(user.id, id)).limit(1)
  if (!existing) return { ok: false, error: 'User not found.' }

  const hash = await hashPassword(password)
  await db.transaction(async (tx) => {
    const [credential] = await tx
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.userId, id), eq(account.providerId, 'credential')))
      .limit(1)
    if (credential) {
      await tx.update(account).set({ password: hash, updatedAt: new Date() }).where(eq(account.id, credential.id))
    } else {
      await tx.insert(account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: hash })
    }
    await tx.delete(session).where(eq(session.userId, id))
  })
  return { ok: true, data: undefined }
}
