// Applies a SQL migration file inside a transaction.
// Usage: node --env-file=.env.development.local scripts/run-sql.mjs scripts/002-item-master.sql
import { readFile } from 'node:fs/promises'
import pg from 'pg'

const [file] = process.argv.slice(2)
if (!file) {
  console.error('Usage: run-sql.mjs <file.sql>')
  process.exit(1)
}

const sql = await readFile(file, 'utf8')
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
const client = await pool.connect()
try {
  await client.query('BEGIN')
  await client.query(sql)
  await client.query('COMMIT')
  console.log(`Applied ${file}`)
} catch (error) {
  await client.query('ROLLBACK')
  console.error(error)
  process.exitCode = 1
} finally {
  client.release()
  await pool.end()
}
