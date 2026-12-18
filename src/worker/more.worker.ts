/** Runs "What would let you build more" apart from the main result, so that it never delays it. */
import { whatMore, type More } from '../designs/more'
import type { SolveInput, SolveResult } from '../rules/types'

self.onmessage = (event: MessageEvent<{ id: number; input: SolveInput; base: SolveResult }>) => {
  const { id, input, base } = event.data
  let more: More[] = []
  try {
    more = whatMore(input, base)
  } catch (error) {
    console.error(error)
  }
  self.postMessage({ id, more })
}
