import type { View } from './store'

export const PANEL = { left: 300, right: 350, gap: 12 } // same as --left, --right and --gap in styles.css

/** Screen space that the open panels cover, for one view. */
export function covered(view: View, leftOpen: boolean, rightOpen: boolean, part: 'map' | '3d') {
  const left = leftOpen ? PANEL.left + PANEL.gap * 2 : 0
  const right = rightOpen ? PANEL.right + PANEL.gap * 2 : 0
  if (view === 'split') return part === 'map' ? { left, right: 0 } : { left: 0, right }
  return { left, right }
}
