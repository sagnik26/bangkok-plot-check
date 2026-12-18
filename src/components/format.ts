export const area = (v: number) => `${Math.round(v).toLocaleString('en-US')} m²`
export const metres = (v: number) => `${Number(v.toFixed(1))} m`
const millions = (v: number) => {
  const m = v / 1e6
  return (m < 10 ? Math.round(m * 10) / 10 : Math.round(m)).toLocaleString('en-US')
}
/** A cost range in million baht, for example "฿150–210 million". */
export const millionBaht = (r: { low: number; high: number }) => `฿${millions(r.low)}–${millions(r.high)} million`
/** A range per m², to the nearest 100 baht. */
export const bahtPerM2 = (r: { low: number; high: number }) => {
  const round = (v: number) => (Math.round(v / 100) * 100).toLocaleString('en-US')
  return `฿${round(r.low)}–${round(r.high)}`
}
export const plural = (n: number, word: string) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`
