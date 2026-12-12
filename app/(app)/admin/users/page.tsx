import { NoAccess } from '@/components/items/no-access'
import { PageContainer } from '@/components/shell/page-container'
import { UserManager } from '@/components/users/user-manager'
import { getUserAdmin, listUsers } from '@/lib/users/service'

export const metadata = { title: 'Users' }

export default async function UsersPage() {
  const admin = await getUserAdmin()
  if (!admin) {
    return (
      <PageContainer title="Users">
        <NoAccess />
      </PageContainer>
    )
  }
  const users = await listUsers()
  return (
    <PageContainer title="Users" description="Create accounts, assign roles, set initials and manage access.">
      <UserManager initialUsers={users} currentUserId={admin.userId} />
    </PageContainer>
  )
}
