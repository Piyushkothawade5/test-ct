import { Alert } from 'antd'
import { NoAccess } from '@/components/items/no-access'
import { PageContainer } from '@/components/shell/page-container'
import { WorkOrderGrid } from '@/components/work-orders/work-order-grid'
import { getWorkOrderActor } from '@/lib/work-orders/access'
import { listWorkOrders } from '@/lib/work-orders/queries'
import { SettingsError } from '@/lib/work-orders/settings'

export const metadata = { title: 'Work Order search grid' }

export default async function WorkOrderGridPage() {
  const actor = await getWorkOrderActor('view')
  if (!actor) {
    return (
      <PageContainer title="Search grid">
        <NoAccess />
      </PageContainer>
    )
  }

  try {
    const rows = await listWorkOrders()
    return (
      <PageContainer title="Search grid" description="All Work Orders in TI Number order. Edit cells in place; every change saves automatically." fullWidth>
        <WorkOrderGrid initialRows={rows} canEdit={actor.canEdit} />
      </PageContainer>
    )
  } catch (error) {
    const message = error instanceof SettingsError ? error.message : 'Work Orders could not be loaded. Please try again.'
    return (
      <PageContainer title="Search grid">
        <Alert type="error" showIcon message={message} />
      </PageContainer>
    )
  }
}
