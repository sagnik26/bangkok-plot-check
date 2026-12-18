/** Condo homes by size. The panel keeps the text that the user types. Only a mix that can be used goes to the solver. */
import { useState } from 'react'
import { MAX_UNIT_TYPES, mixProblem } from '../../rules/units'
import type { UnitType } from '../../rules/types'

type Row = { id: number; size: string; share: string }
let nextId = 0
const rowOf = (u: UnitType): Row => ({ id: nextId++, size: String(u.size), share: String(u.share) })
const toMix = (rows: Row[]): UnitType[] => rows.map((r) => ({ size: Number(r.size), share: Number(r.share) }))

export const FIRST_MIX: UnitType[] = [{ size: 30, share: 70 }, { size: 65, share: 30 }]

export function MixEditor({ mix, onChange }: { mix: UnitType[]; onChange: (mix: UnitType[]) => void }) {
  const [rows, setRows] = useState(() => mix.map(rowOf))
  const problem = mixProblem(toMix(rows))
  const update = (next: Row[]) => {
    setRows(next)
    const value = toMix(next)
    if (mixProblem(value) === null) onChange(value)
  }
  const edit = (id: number, patch: Partial<Row>) => update(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  return (
    <div className="mix">
      <div className="mix-row mix-head" aria-hidden><span>Size, m²</span><span>Share of homes, %</span><span /></div>
      {rows.map((r, i) => (
        <div className="mix-row" key={r.id}>
          <input type="number" inputMode="decimal" min={20} step={1} value={r.size} aria-label={`Size of unit type ${i + 1} in m²`} aria-invalid={!(Number(r.size) >= 20)} onChange={(e) => edit(r.id, { size: e.target.value })} />
          <input type="number" inputMode="decimal" min={1} max={100} step={5} value={r.share} aria-label={`Share of unit type ${i + 1} in percent`} onChange={(e) => edit(r.id, { share: e.target.value })} />
          <button className="ghost" disabled={rows.length < 2} onClick={() => update(rows.filter((x) => x.id !== r.id))} aria-label={`Remove unit type ${i + 1}`} title="Remove">✕</button>
        </div>
      ))}
      {problem && <p className="mix-problem" role="alert">{problem} The result uses the last mix without a problem.</p>}
      {rows.length < MAX_UNIT_TYPES && (
        <button className="ghost small-btn" onClick={() => update([...rows, rowOf({ size: 45, share: Math.max(0, 100 - toMix(rows).reduce((s, u) => s + (u.share || 0), 0)) })])}>Add a unit type</button>
      )}
    </div>
  )
}
