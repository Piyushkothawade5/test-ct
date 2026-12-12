import Image from 'next/image'
import { brand } from '@/lib/brand'

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh bg-surface">
      <aside className="relative hidden w-1/2 max-w-2xl overflow-hidden bg-ink lg:flex">
        <Image
          src="/images/ct-winding.png"
          alt="Current transformer cores being wound with copper wire on the shop floor"
          fill
          priority
          sizes="50vw"
          className="object-cover opacity-70"
        />
        <div className="relative flex w-full flex-col justify-between bg-ink/40 p-10 text-surface">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-md bg-copper font-mono text-sm font-medium text-surface">
              SP
            </span>
            <div className="flex flex-col">
              <span className="text-sm font-semibold">{brand.companyShort}</span>
              <span className="text-xs text-surface/70">{brand.location}</span>
            </div>
          </div>
          <div className="flex max-w-md flex-col gap-3">
            <span className="font-mono text-xs uppercase tracking-widest text-copper">
              {brand.productShort}
            </span>
            <h2 className="text-balance text-3xl font-semibold leading-tight">
              {brand.product}
            </h2>
            <p className="text-pretty leading-relaxed text-surface/80">
              Work Orders, Technical Instructions and their review, in one controlled record.
            </p>
          </div>
        </div>
      </aside>
      <section className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="flex w-full max-w-sm flex-col gap-8">
          <div className="flex items-center gap-3 lg:hidden">
            <span className="flex size-10 items-center justify-center rounded-md bg-copper font-mono text-sm font-medium text-surface">
              SP
            </span>
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-ink">{brand.productShort}</span>
              <span className="text-xs text-steel">{brand.company}</span>
            </div>
          </div>
          {children}
          <p className="text-xs leading-relaxed text-steel">
            {brand.company}, {brand.location}. Accounts are issued by your administrator.
          </p>
        </div>
      </section>
    </main>
  )
}
