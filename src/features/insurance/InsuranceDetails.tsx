import type { ReactNode } from 'react'

export function DetailHeader({ title, status, tone, children }: {
  title: string; status?: string; tone?: string; children?: ReactNode
}) {
  return <header className="insurance-detail-header">
    <div><h3>{title}</h3>{status && <span className="insurance-status" data-status={tone}>{status}</span>}</div>
    {children}
  </header>
}

export function DetailFacts({ items, highlighted = false }: {
  items: readonly (readonly [string, ReactNode])[]; highlighted?: boolean
}) {
  return <dl className={highlighted ? 'insurance-facts insurance-facts-highlighted' : 'insurance-facts'}>
    {items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl>
}
