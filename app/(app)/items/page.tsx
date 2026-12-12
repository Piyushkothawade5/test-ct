import { AddItemButton } from '@/components/items/item-actions'
import { PageContainer } from '@/components/shell/page-container'
import { ItemList } from '@/components/items/item-list'
import { NoAccess } from '@/components/items/no-access'
import { getItemActor } from '@/lib/items/access'
import { getFilterOptions, listItems, PAGE_SIZE, parseListFilters } from '@/lib/items/queries'

export const metadata = { title: 'Item master' }

export default async function ItemsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const actor = await getItemActor('view')
  if (!actor) {
    return (
      <PageContainer title="Item master">
        <NoAccess />
      </PageContainer>
    )
  }

  const filters = parseListFilters(await searchParams)
  const [{ rows, total }, options] = await Promise.all([listItems(filters), getFilterOptions()])

  return (
    <PageContainer
      title="Item master"
      description="CT and VT item definitions with core, winding and drawing data."
      fullWidth
      extra={actor.canEdit && <AddItemButton />}
    >
      <ItemList
        rows={rows}
        total={total}
        page={filters.page}
        pageSize={PAGE_SIZE}
        canEdit={actor.canEdit}
        ctTypes={options.ctTypes}
        customers={options.customers}
      />
    </PageContainer>
  )
}
