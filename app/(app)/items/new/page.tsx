import { PageContainer } from '@/components/shell/page-container'
import { ItemForm } from '@/components/items/item-form'
import { NoAccess } from '@/components/items/no-access'
import { getItemActor } from '@/lib/items/access'
import { getFilterOptions, getReferenceOptions } from '@/lib/items/queries'

export const metadata = { title: 'New item' }

export default async function NewItemPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const rawCode = typeof params.itemCode === 'string' ? params.itemCode.trim() : ''
  const rawReturn = typeof params.returnTo === 'string' ? params.returnTo : ''
  const itemCode = /^[0-9]{1,12}$/.test(rawCode) ? rawCode : undefined
  const returnTo = /^\/work-orders(\?[A-Za-z0-9=&_-]*)?$/.test(rawReturn) ? rawReturn : undefined
  const actor = await getItemActor('edit')
  if (!actor) {
    return (
      <PageContainer title="New item">
        <NoAccess />
      </PageContainer>
    )
  }
  const [references, options] = await Promise.all([getReferenceOptions(), getFilterOptions()])

  return (
    <PageContainer title="New item" description="Choose the item code type to see its fields.">
      <ItemForm
        references={references}
        ctTypeOptions={options.ctTypes}
        customerOptions={options.customers}
        initialItemCode={itemCode}
        returnTo={returnTo}
      />
    </PageContainer>
  )
}
