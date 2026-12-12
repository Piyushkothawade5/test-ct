import { notFound } from 'next/navigation'
import { PageContainer } from '@/components/shell/page-container'
import { ItemForm } from '@/components/items/item-form'
import { NoAccess } from '@/components/items/no-access'
import { getItemActor } from '@/lib/items/access'
import { getFilterOptions, getItem, getReferenceOptions } from '@/lib/items/queries'

export default async function EditItemPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await getItemActor('edit')
  if (!actor) {
    return (
      <PageContainer title="Edit item">
        <NoAccess />
      </PageContainer>
    )
  }
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) notFound()
  const [item, references, options] = await Promise.all([getItem(id), getReferenceOptions(), getFilterOptions()])
  if (!item) notFound()

  return (
    <PageContainer title={`Edit item ${item.itemCode}`}>
      <ItemForm item={item} references={references} ctTypeOptions={options.ctTypes} customerOptions={options.customers} />
    </PageContainer>
  )
}
