import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { navForRole, toRole } from '@/lib/nav'
import { AppShell, SIDER_COOKIE } from '@/components/shell/app-shell'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/login')

  const role = toRole(session.user.role)
  const collapsed = (await cookies()).get(SIDER_COOKIE)?.value === '1'

  return (
    <AppShell
      user={{ name: session.user.name, email: session.user.email, role }}
      nav={navForRole(role)}
      initialCollapsed={collapsed}
    >
      {children}
    </AppShell>
  )
}
