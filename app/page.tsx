import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { SignOutButton } from '@/components/auth/sign-out-button'

export default async function HomePage() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/login')

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-surface p-6 text-center">
      <span className="font-mono text-xs uppercase tracking-widest text-copper">CT-TI</span>
      <h1 className="text-balance text-2xl font-semibold text-ink">Signed in as {session.user.name}</h1>
      <p className="text-steel">
        {session.user.email} &middot; role: {session.user.role}
      </p>
      <p className="max-w-md text-pretty leading-relaxed text-steel">
        Module selection (Work Order or TI) will appear here in the next step.
      </p>
      <SignOutButton />
    </main>
  )
}
