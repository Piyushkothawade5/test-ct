'use server'

import { revalidatePath } from 'next/cache'
import {
  createUser,
  getUserAdmin,
  resetUserPassword,
  updateUser,
  type UserInput,
  type UserResult,
  type UserRow,
} from '@/lib/users/service'

const DENIED = { ok: false as const, error: "You don't have permission to manage users." }

export async function createUserAction(input: UserInput): Promise<UserResult<UserRow>> {
  const admin = await getUserAdmin()
  if (!admin) return DENIED
  const result = await createUser(input)
  if (result.ok) revalidatePath('/admin/users')
  return result
}

export async function updateUserAction(id: string, input: UserInput): Promise<UserResult<UserRow>> {
  const admin = await getUserAdmin()
  if (!admin) return DENIED
  if (typeof id !== 'string' || !id) return { ok: false, error: 'Invalid user.' }
  const result = await updateUser(admin.userId, id, input)
  if (result.ok) revalidatePath('/admin/users')
  return result
}

export async function resetPasswordAction(id: string, password: string): Promise<UserResult> {
  const admin = await getUserAdmin()
  if (!admin) return DENIED
  if (typeof id !== 'string' || !id) return { ok: false, error: 'Invalid user.' }
  return resetUserPassword(id, password)
}
