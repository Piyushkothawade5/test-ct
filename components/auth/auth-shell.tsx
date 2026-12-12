import Image from 'next/image'
import { brand } from '@/lib/brand'

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh bg-surface">
      <aside className="relative hidden w-1/2 max-w-2xl overflow-hidden bg-auth-photo-ink lg:flex">
        <Image
          src="/images/ct-winding.png"
          alt="Current transformer cores being wound with copper wire on the shop floor"
          fill
          priority
          sizes="50vw"
          className="object-cover opacity-70"
        />
        <div className="relative flex w-full flex-col justify-between bg-auth-photo-ink/40 p-10 text-gray-0">
          <div className="flex items-center gap-4">
            <Image
              src={brand.logo}
              alt="Shubhada Polymers company logo"
              width={142}
              height={45}
              unoptimized
              priority
              className="h-11 w-auto object-contain"
            />
            <span className="text-xs text-gray-0/70">{brand.location}</span>
          </div>
          <div className="flex max-w-md flex-col gap-3">
            <span className="font-mono text-xs uppercase tracking-widest text-geekblue-0">
              {brand.productShort}
            </span>
            <h2 className="text-balance text-3xl font-semibold leading-tight">
              {brand.product}
            </h2>
            <p className="text-pretty leading-relaxed text-gray-0/80">
              Work Orders, Technical Instructions and their review, in one controlled record.
            </p>
          </div>
        </div>
      </aside>
      <section className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="flex w-full max-w-sm flex-col gap-8">
          <div className="flex items-center gap-3 lg:hidden">
            <Image
              src={brand.logo}
              alt="Shubhada Polymers company logo"
              width={124}
              height={39}
              unoptimized
              priority
              className="h-10 w-auto object-contain"
            />
            <span className="text-sm font-semibold text-ink">{brand.productShort}</span>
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
