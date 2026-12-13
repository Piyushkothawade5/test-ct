import { and, asc, desc, eq, ne, sql } from 'drizzle-orm'
import { NoAccess } from '@/components/items/no-access'
import { PageContainer } from '@/components/shell/page-container'
import { LabelTiList, type LabelTiRow } from '@/components/labels/label-ti-list'
import { db } from '@/lib/db'
import { labelSerial, labelUnlockRequest, technicalInstruction, workOrder } from '@/lib/db/schema'
import { getLabelUser } from '@/lib/labels/access'

export const metadata = { title: 'Label printing | CT-TI' }

export default async function LabelsPage() {
  const actor = await getLabelUser()
  if (!actor) {
    return (
      <PageContainer title="Label printing">
        <NoAccess />
      </PageContainer>
    )
  }

  const tis = await db
    .select({
      id: technicalInstruction.id,
      tiNumber: workOrder.tiNumber,
      itemCode: sql<string>`${technicalInstruction.data}->'order'->>'itemCode'`,
      quantity: workOrder.quantity,
    })
    .from(technicalInstruction)
    .innerJoin(workOrder, eq(workOrder.id, technicalInstruction.workOrderId))
    .where(eq(technicalInstruction.status, 'checked'))
    .orderBy(desc(technicalInstruction.updatedAt))
    .limit(300)

  const serials = await db
    .select({ tiId: labelSerial.tiId, serial: labelSerial.serial, printCount: labelSerial.printCount, status: labelSerial.status })
    .from(labelSerial)
    .where(ne(labelSerial.status, 'failed'))
    .orderBy(asc(labelSerial.id))

  const requests = await db
    .select({
      id: labelUnlockRequest.id,
      tiId: labelUnlockRequest.tiId,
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
    .orderBy(desc(labelUnlockRequest.createdAt))

  const rows: LabelTiRow[] = tis.map((ti) => {
    const mine = serials.filter((s) => s.tiId === ti.id)
    const latest = requests.find((r) => r.tiId === ti.id)
    return {
      id: ti.id,
      tiNumber: ti.tiNumber,
      itemCode: ti.itemCode,
      total: ti.quantity,
      used: mine.length,
      printedSerials: mine.filter((s) => s.status === 'printed').map((s) => ({ serial: s.serial, printCount: s.printCount })),
      request: latest && latest.status !== 'used' ? { ...latest, mine: latest.requestedBy === actor.userId } : null,
    }
  })

  return (
    <PageContainer title="Label printing" description="Print serial labels for checked TIs. Expand a printed TI to request an unlock and reprint.">
      <LabelTiList rows={rows} />
    </PageContainer>
  )
}
