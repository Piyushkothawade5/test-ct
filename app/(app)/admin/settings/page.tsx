import { NoAccess } from '@/components/items/no-access'
import { PageContainer } from '@/components/shell/page-container'
import { ApproverSetting } from '@/components/settings/approver-setting'
import { defaultApprover, listApproverCandidates } from '@/lib/ti/service'
import { getUserAdmin } from '@/lib/users/service'

export const metadata = { title: 'Settings' }

export default async function SettingsPage() {
  const admin = await getUserAdmin()
  if (!admin) {
    return (
      <PageContainer title="Settings">
        <NoAccess />
      </PageContainer>
    )
  }
  const [candidates, approver] = await Promise.all([listApproverCandidates(), defaultApprover()])
  return (
    <PageContainer title="Settings" description="System rules for Technical Instructions.">
      <ApproverSetting candidates={candidates} currentId={approver?.id ?? null} />
    </PageContainer>
  )
}
