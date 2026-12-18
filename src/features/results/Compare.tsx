/** The three designs side by side, with the first numbers for a purchase decision. */
import type { Design } from '../../rules/types'
import type { Value } from '../../designs/value'
import { area, bahtPerM2, millionBaht } from '../../components/format'
import { COST_SOURCE } from '../../rules/costs'

export const SHORT: Record<string, string> = { max: 'Biggest', open: 'More garden', tower: 'Tower' }

/** The words that each cost needs next to it. */
export function CostNote({ own }: { own: boolean }) {
  return (
    <p className="hint small">
      Early estimate, not a quotation. It leaves out land, fees, tax on the sale, finance, design, lifts and interior work.{' '}
      {own ? 'Rates: yours, from Options.' : <>Rates: <a href={COST_SOURCE.url} target="_blank" rel="noreferrer">{COST_SOURCE.name}</a>, {COST_SOURCE.date}.</>}
    </p>
  )
}

export function Compare({ designs, values, office, own }: { designs: Design[]; values: (Value | null)[]; office: boolean; own: boolean }) {
  const net = office ? 'Lettable area' : 'Saleable area'
  const rows: { label: string; cell: (d: Design, v: Value) => string }[] = [
    { label: 'Floor area', cell: (d) => area(d.gfa) },
    { label: net, cell: (_, v) => area(v.net) },
    { label: 'Floors', cell: (d) => String(d.floors.length) },
    { label: 'Parking', cell: (d) => String(d.spaces) },
    { label: 'Cost', cell: (_, v) => (v.cost ? millionBaht(v.cost) : '–') },
    { label: `Cost per m² of ${net.toLowerCase()}`, cell: (_, v) => (v.perNet ? bahtPerM2(v.perNet) : '–') },
  ]
  const why = values.find((v) => v?.why)?.why
  return (
    <>
      <table className="compare">
        <thead><tr><th scope="col"><span className="sr-only">Value</span></th>{designs.map((d) => <th scope="col" key={d.id}>{SHORT[d.id]}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              {designs.map((d, i) => <td key={d.id}>{values[i] ? r.cell(d, values[i]!) : 'does not fit'}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {why && <p className="hint small">{why}</p>}
      <CostNote own={own} />
    </>
  )
}
