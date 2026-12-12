import { NoAccess } from '@/components/items/no-access'
import { PageContainer } from '@/components/shell/page-container'
import { TiTable } from '@/components/ti/ti-table'
import { getTiActor } from '@/lib/ti/access'
import { listTis } from '@/lib/ti/queries'

export const metadata = { title: 'TI review queue' }

export default async function TiReviewPage() {
  const actor = await getTiActor()
  if (!actor?.canReview) {
    return (
      <PageContainer title="Review queue">
        <NoAccess title="No access to review TIs" />
      </PageContainer>
    )
  }
  const rows = await listTis('review')
  return (
    <PageContainer title="Review queue" description="Technical Instructions sent for checking, oldest first." fullWidth>
      <TiTable rows={rows} mode="review" />
    </PageContainer>
  )
}
