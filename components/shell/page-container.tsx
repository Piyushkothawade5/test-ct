type PageContainerProps = {
  title: string
  description?: string
  extra?: React.ReactNode
  fullWidth?: boolean
  children: React.ReactNode
}

export function PageContainer({ title, description, extra, fullWidth = false, children }: PageContainerProps) {
  return (
    <div className="mx-auto flex w-full flex-col gap-6" style={{ maxWidth: fullWidth ? undefined : 1152 }}>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-balance text-xl font-semibold text-ink">{title}</h1>
          {description && <p className="m-0 text-pretty leading-relaxed text-steel">{description}</p>}
        </div>
        {extra}
      </header>
      {children}
    </div>
  )
}
