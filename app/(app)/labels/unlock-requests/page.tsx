import { desc, eq } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { NoAccess } from '@/components/items/no-access'
import { PageContainer } from '@/components/shell/page-container'
import { LabelUnlockRequests } from '@/components/labels/label-unlock-requests'
import { db } from '@/lib/db'
import { labelUnlockRequest, technicalInstruction, user, workOrder } from '@/lib/db/schema'
import { getLabelAdmin } from '@/lib/labels/access'

export const metadata = { title: 'Label unlock requests' }

const requester = alias(user, 'requester')
const decider = alias(user, 'decider')

export default async function LabelUnlockRequestsPage() {
  if (!(await getLabelAdmin())) {
    return (
      <PageContainer title="Label unlock requests">
        <NoAccess />
      </PageContainer>
    )
  }

  const rows = await db
    .select({
      id: labelUnlockRequest.id,
      tiId: labelUnlockRequest.tiId,
      tiNumber: workOrder.tiNumber,
      fromSerial: labelUnlockRequest.fromSerial,
      toSerial: labelUnlockRequest.toSerial,
      serialCount: labelUnlockRequest.serialCount,
      copies: labelUnlockRequest.copies,
      reason: labelUnlockRequest.reason,
      status: labelUnlockRequest.status,
      decisionNote: labelUnlockRequest.decisionNote,
      requestedBy: requester.name,
      decidedBy: decider.name,
      createdAt: labelUnlockRequest.createdAt,
    })
    .from(labelUnlockRequest)
    .innerJoin(technicalInstruction, eq(technicalInstruction.id, labelUnlockRequest.tiId))
    .innerJoin(workOrder, eq(workOrder.id, technicalInstruction.workOrderId))
    .leftJoin(requester, eq(requester.id, labelUnlockRequest.requestedBy))
    .leftJoin(decider, eq(decider.id, labelUnlockRequest.decidedBy))
    .orderBy(desc(labelUnlockRequest.createdAt))
    .limit(300)

  return (
    <PageContainer title="Label unlock requests" description="Approve or reject reprints of serials that are already printed. Each approval can be printed once.">
      <LabelUnlockRequests rows={rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }))} />
    </PageContainer>
  )
}
