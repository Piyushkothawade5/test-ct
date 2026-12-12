import Link from 'next/link'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { and, asc, desc, eq, ne, sql } from 'drizzle-orm'
import { Button, Result } from 'antd'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { labelSerial, labelUnlockRequest, user } from '@/lib/db/schema'
import { findLink, toRole } from '@/lib/nav'
import { getTi } from '@/lib/ti/queries'
import { getLabelTemplate, sourceFromTi } from '@/lib/labels/queries'
import { labelValues, rowCountFor } from '@/lib/labels/rows'
import { nthSerial } from '@/lib/labels/serials'
import { LabelPrint } from '@/components/labels/label-print'

export const metadata = { title: 'Print labels | CT-TI' }

function Message({ title, text }: { title: string; text: string }) {
  return (
    <Result
      status="warning"
      title={title}
      subTitle={text}
      extra={
        <Link href="/">
          <Button type="primary">Back to home</Button>
        </Link>
      }
    />
  )
}

export default async function LabelPrintPage({ searchParams }: { searchParams: Promise<{ ti?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/login')
  const [record] = await db.select({ role: user.role, active: user.active }).from(user).where(eq(user.id, session.user.id)).limit(1)
  if (!record?.active || !findLink('/labels')?.roles.includes(toRole(record.role))) {
    return <Message title="No access" text="Only users and administrators can print labels." />
  }

  const tiId = Number((await searchParams).ti)
  const ti = Number.isInteger(tiId) && tiId > 0 ? await getTi(tiId) : null
  if (!ti) return <Message title="TI not found" text="Open the print page from a checked TI." />
  if (ti.status !== 'checked') return <Message title="TI not checked" text="Labels can be printed only after the TI is checked." />

  const source = sourceFromTi(ti)
  const template = await getLabelTemplate(ti.data.order.itemCode, rowCountFor(source))
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(labelSerial)
    .where(and(eq(labelSerial.tiId, tiId), ne(labelSerial.status, 'failed')))
  const printedRows = await db
    .select({ serial: labelSerial.serial, printCount: labelSerial.printCount })
    .from(labelSerial)
    .where(and(eq(labelSerial.tiId, tiId), eq(labelSerial.status, 'printed')))
    .orderBy(asc(labelSerial.id))
  const [latestRequest] = await db
    .select({
      id: labelUnlockRequest.id,
      status: labelUnlockRequest.status,
      fromSerial: labelUnlockRequest.fromSerial,
      toSerial: labelUnlockRequest.toSerial,
      serialCount: labelUnlockRequest.serialCount,
      copies: labelUnlockRequest.copies,
      reason: labelUnlockRequest.reason,
      decisionNote: labelUnlockRequest.decisionNote,
      requestedBy: labelUnlockRequest.requestedBy,
    })
    .from(labelUnlockRequest)
    .where(eq(labelUnlockRequest.tiId, tiId))
    .orderBy(desc(labelUnlockRequest.createdAt))
    .limit(1)
  const quantity = ti.data.order.quantity
  const nextSerial = nthSerial(source.firstSerial, Math.min(count, Math.max(0, quantity - 1)))

  return (
    <LabelPrint
      tiId={tiId}
      tiNumber={ti.tiNumber}
      itemCode={ti.data.order.itemCode}
      template={template}
      values={labelValues(source, nextSerial)}
      nextSerial={nextSerial}
      printed={count}
      total={quantity}
      firstSerial={source.firstSerial}
      printedSerials={printedRows}
      request={latestRequest && latestRequest.status !== 'used' ? { ...latestRequest, mine: latestRequest.requestedBy === session.user.id } : null}
    />
  )
}
