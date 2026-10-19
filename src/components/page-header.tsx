import type { ReactNode } from 'react'

export function PageHeader({ title, description }: { title: string; description?: ReactNode }) {
  return (
    <div className="mb-6 space-y-1">
      <h1 className="font-heading text-2xl font-semibold">{title}</h1>
      {description !== undefined && <p className="text-muted-foreground">{description}</p>}
    </div>
  )
}
