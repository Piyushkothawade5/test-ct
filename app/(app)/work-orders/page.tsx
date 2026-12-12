import { NoAccess } from '@/components/items/no-access'
import { PageContainer } from '@/components/shell/page-container'
import { WorkOrderForm } from '@/components/work-orders/work-order-form'
import { getWorkOrderActor } from '@/lib/work-orders/access'
import { getNeighbours, getWorkOrder } from '@/lib/work-orders/queries'
import { loadSettings, SettingsError } from '@/lib/work-orders/settings'
import { Alert } from 'antd'

export const metadata = { title: 'Work Order entry' }

export default async function WorkOrderEntryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const actor = await getWorkOrderActor('view')
  if (!actor) {
    return (
      <PageContainer title="Work Order entry">
        <NoAccess />
      </PageContainer>
    )
  }

  const { id: rawId } = await searchParams
  const id = typeof rawId === 'string' && /^\d+$/.test(rawId) ? Number(rawId) : null

  try {
    const settings = await loadSettings()
    const [row, neighbours] = await Promise.all([
      id ? getWorkOrder(id) : Promise.resolve(null),
      id ? getNeighbours(id) : Promise.resolve({ previousId: null, nextId: null }),
    ])

    if (id && !row) {
      return (
        <PageContainer title="Work Order entry">
          <Alert type="error" showIcon message="That Work Order could not be found." />
        </PageContainer>
      )
    }
    if (!id && !actor.canEdit) {
      return (
        <PageContainer title="Work Order entry">
          <NoAccess title="No access to create Work Orders" />
        </PageContainer>
      )
    }

    return (
      <PageContainer
        title={row ? `Work Order ${row.tiNumber}` : 'New Work Order'}
        description="Create and edit Work Orders against a master item."
      >
        <WorkOrderForm
          row={row}
          previousId={neighbours.previousId}
          nextId={neighbours.nextId}
          canEdit={actor.canEdit}
          requiredKeys={settings.required}
        />
      </PageContainer>
    )
  } catch (error) {
    const message = error instanceof SettingsError ? error.message : 'Work Orders could not be loaded. Please try again.'
    return (
      <PageContainer title="Work Order entry">
        <Alert type="error" showIcon message={message} />
      </PageContainer>
    )
  }
}
