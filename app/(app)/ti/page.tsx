import { NoAccess } from '@/components/items/no-access'
import { PageContainer } from '@/components/shell/page-container'
import { TiTable } from '@/components/ti/ti-table'
import { getTiActor } from '@/lib/ti/access'
import { listTis } from '@/lib/ti/queries'
import { backfillMissingTis } from '@/lib/ti/service'

export const metadata = { title: 'TI register' }

export default async function TiRegisterPage() {
  const actor = await getTiActor()
  if (!actor?.canView) {
    return (
      <PageContainer title="TI register">
        <NoAccess />
      </PageContainer>
    )
  }
  await backfillMissingTis()
  const rows = await listTis('all')
  return (
    <PageContainer title="TI register" description="Every Technical Instruction, created automatically with its Work Order." fullWidth>
      <TiTable rows={rows} mode="register" />
    </PageContainer>
  )
}
