import { notFound } from 'next/navigation'
import { NoAccess } from '@/components/items/no-access'
import { PageContainer } from '@/components/shell/page-container'
import { TiForm } from '@/components/ti/ti-form'
import { getTiActor } from '@/lib/ti/access'
import { getTi, getTiNeighbours } from '@/lib/ti/queries'
import { defaultApprover } from '@/lib/ti/service'
import type { TiStatus } from '@/lib/ti/types'

export const metadata = { title: 'Technical Instruction' }

const listStatuses: Record<string, TiStatus[]> = {
  queue: ['pending_check', 'rejected'],
  review: ['pending_check'],
  register: ['pending_check', 'rejected', 'checked'],
}

export default async function TiViewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ from?: string }>
}) {
  const [{ id }, { from }] = await Promise.all([params, searchParams])
  const actor = await getTiActor()
  if (!actor?.canView) {
    return (
      <PageContainer title="Technical Instruction">
        <NoAccess />
      </PageContainer>
    )
  }
  const tiId = Number(id)
  if (!Number.isInteger(tiId) || tiId <= 0) notFound()
  const ti = await getTi(tiId)
  if (!ti) notFound()

  const source = from && from in listStatuses ? from : 'register'
  const [neighbours, approver] = await Promise.all([getTiNeighbours(tiId, listStatuses[source]), defaultApprover()])

  return (
    <PageContainer title="Technical Instruction" description={`${ti.data.order.customerName} · ${ti.data.order.itemCode}`} fullWidth>
      <TiForm
        key={`${ti.id}-${ti.updatedAt}`}
        ti={ti}
        canEdit={actor.canEdit}
        canReview={actor.canReview}
        isAdmin={actor.isAdmin}
        userId={actor.userId}
        previousId={neighbours.previousId}
        nextId={neighbours.nextId}
        from={source}
        approverName={approver?.name ?? null}
      />
    </PageContainer>
  )
}
