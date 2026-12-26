import type { ReactNode } from 'react'

type PageHeaderProps = {
  title: ReactNode
  meta?: ReactNode
  action?: ReactNode
}

export function PageHeader({ title, meta, action }: PageHeaderProps) {
  return (
    <header className="flex items-end justify-between gap-4">
      <div className="min-w-0 space-y-1">
        <h1 className="break-words text-2xl [word-break:auto-phrase] font-bold tracking-tight lg:text-3xl">{title}</h1>
        {meta && <div className="text-sm text-muted-foreground">{meta}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  )
}

export function SectionHeading({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="text-base font-semibold">{children}</h2>
      {aside && <div className="text-xs text-muted-foreground">{aside}</div>}
    </div>
  )
}
