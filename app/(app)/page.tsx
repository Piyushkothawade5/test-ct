import Link from 'next/link'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { Card } from 'antd'
import { auth } from '@/lib/auth'
import { isGroup, navForRole, roleLabels, toRole } from '@/lib/nav'
import { NavIcon } from '@/components/shell/nav-icon'
import { PageContainer } from '@/components/shell/page-container'

export default async function HomePage() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/login')

  const role = toRole(session.user.role)
  const groups = navForRole(role).filter(isGroup)

  return (
    <PageContainer
      title={`Welcome, ${session.user.name}`}
      description={`Signed in as ${roleLabels[role]}. Choose where to start.`}
    >
      {groups.map((group) => (
        <section key={group.key} aria-labelledby={`group-${group.key}`} className="flex flex-col gap-3">
          <h2 id={`group-${group.key}`} className="m-0 text-sm font-semibold uppercase tracking-wide text-steel">
            {group.label}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {group.children.map((link) => (
              <Link key={link.key} href={link.href} className="block">
                <Card hoverable size="small" className="h-full">
                  <div className="flex items-start gap-3">
                    <span className="text-lg text-primary">
                      <NavIcon name={link.icon} />
                    </span>
                    <div className="flex flex-col gap-1">
                      <span className="font-semibold text-ink">{link.label}</span>
                      <span className="text-pretty text-sm leading-relaxed text-steel">{link.description}</span>
                    </div>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </PageContainer>
  )
}
