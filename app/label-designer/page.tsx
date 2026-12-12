import Link from 'next/link'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { Button, Result } from 'antd'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { user } from '@/lib/db/schema'
import { findLink, toRole } from '@/lib/nav'
import { getLabelSource, getLabelTemplate, listLabelItems } from '@/lib/labels/queries'
import { labelValues, rowCountFor } from '@/lib/labels/rows'
import { LabelDesigner } from '@/components/labels/label-designer'

export const metadata = { title: 'Label designer | CT-TI' }

export default async function LabelDesignerPage({ searchParams }: { searchParams: Promise<{ item?: string; ti?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/login')
  const [record] = await db.select({ role: user.role, active: user.active }).from(user).where(eq(user.id, session.user.id)).limit(1)
  if (!record?.active || !findLink('/labels')?.roles.includes(toRole(record.role))) {
    return (
      <Result
        status="403"
        title="No access"
        subTitle="Only users and administrators can design labels."
        extra={
          <Link href="/">
            <Button type="primary">Back to home</Button>
          </Link>
        }
      />
    )
  }

  const { item, ti } = await searchParams
  const tiId = Number(ti)
  const items = await listLabelItems()
  const itemCode = item && items.some((i) => i.itemCode === item) ? item : null

  const source = itemCode ? await getLabelSource(itemCode, Number.isInteger(tiId) && tiId > 0 ? tiId : undefined) : null
  const rowCount = source ? rowCountFor(source) : 1
  const template = itemCode && source ? await getLabelTemplate(itemCode, rowCount) : null
  const values = source ? labelValues(source, source.firstSerial) : null

  return (
    <LabelDesigner
      key={`${itemCode}-${template?.updatedAt ?? 'new'}`}
      items={items.map((i) => i.itemCode)}
      itemCode={itemCode}
      tiId={Number.isInteger(tiId) && tiId > 0 ? tiId : null}
      template={template}
      values={values}
      sourceNote={source ? (source.tiNumber ? `Data from ${source.tiNumber}` : 'Data from the Item master (no TI yet)') : null}
    />
  )
}
