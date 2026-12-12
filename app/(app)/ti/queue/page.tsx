import { NoAccess } from '@/components/items/no-access'
import { PageContainer } from '@/components/shell/page-container'
import { TiTable } from '@/components/ti/ti-table'
import { getTiActor } from '@/lib/ti/access'
import { listTis } from '@/lib/ti/queries'
import { backfillMissingTis } from '@/lib/ti/service'

export const metadata = { title: 'My TI queue' }

export default async function TiQueuePage() {
  const actor = await getTiActor()
  if (!actor?.canEdit) {
    return (
      <PageContainer title="My TI queue">
        <NoAccess title="No access to prepare TIs" />
      </PageContainer>
    )
  }
  await backfillMissingTis()
  const rows = await listTis('todo')
  return (
    <PageContainer title="My TI queue" description="Technical Instructions are created from Work Orders. Complete the oldest first, then send it for checking." fullWidth>
      <TiTable rows={rows} mode="queue" />
    </PageContainer>
  )
}
