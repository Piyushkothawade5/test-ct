import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Button } from 'antd'
import { EditItemButton } from '@/components/items/item-actions'
import { PageContainer } from '@/components/shell/page-container'
import { ItemView } from '@/components/items/item-view'
import { NoAccess } from '@/components/items/no-access'
import { getItemActor } from '@/lib/items/access'
import { getItem } from '@/lib/items/queries'

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await getItemActor('view')
  if (!actor) {
    return (
      <PageContainer title="Item">
        <NoAccess />
      </PageContainer>
    )
  }
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) notFound()
  const item = await getItem(id)
  if (!item) notFound()

  return (
    <PageContainer
      title={`Item ${item.itemCode}`}
      description={item.customerPartCode ? `Customer part code ${item.customerPartCode}` : undefined}
      extra={
        <div className="flex gap-2">
          <Link href="/items">
            <Button>Back to list</Button>
          </Link>
          {actor.canEdit && <EditItemButton id={item.id} />}
        </div>
      }
    >
      <ItemView item={item} />
    </PageContainer>
  )
}
