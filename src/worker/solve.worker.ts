import { solve } from '../designs/solve'
import type { SolveInput, SolveResult } from '../rules/types'

self.onmessage = (event: MessageEvent<{ id: number; input: SolveInput }>) => {
  const { id, input } = event.data
  let result: SolveResult
  try {
    result = solve(input)
  } catch (error) {
    console.error(error)
    result = { ok: false, reason: 'Cannot calculate this outline.' }
  }
  self.postMessage({ id, result })
}
