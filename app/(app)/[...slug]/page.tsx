import Link from 'next/link'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { Button, Card, Result } from 'antd'
import { auth } from '@/lib/auth'
import { findLink, toRole } from '@/lib/nav'
import { PageContainer } from '@/components/shell/page-container'

export default async function ModulePlaceholderPage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params
  const link = findLink(`/${slug.join('/')}`)
  if (!link) notFound()

  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/login')

  const allowed = link.roles.includes(toRole(session.user.role))

  return (
    <PageContainer title={link.label} description={link.description}>
      <Card>
        {allowed ? (
          <Result
            status="info"
            title="This screen hasn't been built yet"
            subTitle="It's in the navigation so the layout is complete. It will be built in a later step."
          />
        ) : (
          <Result
            status="403"
            title="No access"
            subTitle="Your role doesn't have permission to open this screen."
            extra={
              <Link href="/">
                <Button type="primary">Back to home</Button>
              </Link>
            }
          />
        )}
      </Card>
    </PageContainer>
  )
}
