// Creates (or resets) the first admin account, since public sign-up is closed.
// Usage: node --env-file=.env.development.local scripts/create-admin.mjs <email> <password> [name]
import { randomUUID } from 'node:crypto'
import { hashPassword } from 'better-auth/crypto'
import pg from 'pg'

const [email, password, name = 'Administrator'] = process.argv.slice(2)
if (!email || !password || password.length < 8) {
  console.error('Usage: create-admin.mjs <email> <password (min 8 chars)> [name]')
  process.exit(1)
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
const client = await pool.connect()
try {
  await client.query('BEGIN')
  const normalized = email.trim().toLowerCase()
  const existing = await client.query('SELECT id FROM "user" WHERE email = $1', [normalized])
  const userId = existing.rows[0]?.id ?? randomUUID()

  if (existing.rows.length === 0) {
    await client.query(
      `INSERT INTO "user" (id, name, email, "emailVerified", role, active) VALUES ($1, $2, $3, true, 'admin', true)`,
      [userId, name, normalized],
    )
  } else {
    await client.query(`UPDATE "user" SET role = 'admin', active = true, "updatedAt" = now() WHERE id = $1`, [userId])
  }

  const hash = await hashPassword(password)
  const account = await client.query(
    `SELECT id FROM account WHERE "userId" = $1 AND "providerId" = 'credential'`,
    [userId],
  )
  if (account.rows.length === 0) {
    await client.query(
      `INSERT INTO account (id, "accountId", "providerId", "userId", password) VALUES ($1, $2, 'credential', $2, $3)`,
      [randomUUID(), userId, hash],
    )
  } else {
    await client.query(`UPDATE account SET password = $1, "updatedAt" = now() WHERE id = $2`, [hash, account.rows[0].id])
  }
  await client.query('COMMIT')
  console.log(`Admin ready: ${normalized}`)
} catch (error) {
  await client.query('ROLLBACK')
  throw error
} finally {
  client.release()
  await pool.end()
}
