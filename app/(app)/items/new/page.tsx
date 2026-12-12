import { PageContainer } from '@/components/shell/page-container'
import { ItemForm } from '@/components/items/item-form'
import { NoAccess } from '@/components/items/no-access'
import { getItemActor } from '@/lib/items/access'
import { getFilterOptions, getReferenceOptions } from '@/lib/items/queries'

export const metadata = { title: 'New item' }

export default async function NewItemPage() {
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
      <ItemForm references={references} ctTypeOptions={options.ctTypes} customerOptions={options.customers} />
    </PageContainer>
  )
}
