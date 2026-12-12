import { NoAccess } from '@/components/items/no-access'
import { PageContainer } from '@/components/shell/page-container'
import { ApproverSetting } from '@/components/settings/approver-setting'
import { CtTypeRules } from '@/components/settings/ct-type-rules'
import { MasterData } from '@/components/settings/master-data'
import { SettingsTabs } from '@/components/settings/settings-tabs'
import { ctTypesInUse, listMaterials, listSwg, loadCtRules } from '@/lib/settings/master'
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
  const [candidates, approver, materials, sizes, rules, usage] = await Promise.all([
    listApproverCandidates(),
    defaultApprover(),
    listMaterials(),
    listSwg(),
    loadCtRules(),
    ctTypesInUse(),
  ])
  return (
    <PageContainer title="Settings" description="Master data and system rules.">
      <SettingsTabs
        general={<ApproverSetting candidates={candidates} currentId={approver?.id ?? null} />}
        master={<MasterData materials={materials} sizes={sizes} />}
        ctRules={<CtTypeRules rules={rules} usage={usage} />}
      />
    </PageContainer>
  )
}
