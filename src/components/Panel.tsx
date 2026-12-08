import type { ReactNode } from 'react'

type Props = { side: 'left' | 'right'; title: string; open: boolean; onToggle: () => void; children: ReactNode; tour?: string }

/** Floating panel that collapses to a small button. */
export function Panel({ side, title, open, onToggle, children, tour }: Props) {
  if (!open)
    return (
      <button className={`panel-tab ${side}`} onClick={onToggle} aria-expanded={false}>
        {side === 'left' ? '☰ ' : ''}{title}{side === 'right' ? ' ◂' : ''}
      </button>
    )
  return (
    <aside className={`panel ${side}`} aria-label={title} data-tour={tour}>
      <div className="panel-head">
        <h2>{title}</h2>
        <button className="ghost" onClick={onToggle} aria-expanded aria-label={`Hide ${title.toLowerCase()}`} title="Hide">
          {side === 'left' ? '‹' : '›'}
        </button>
      </div>
      <div className="panel-body">{children}</div>
    </aside>
  )
}
