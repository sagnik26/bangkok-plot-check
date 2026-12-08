import { useSyncExternalStore } from 'react'
import { useStore, type View } from './store'

/** Below this width, Map + 3D always stacks: side by side, each view is too narrow. */
const NARROW = '(max-width: 1279px)' // same as the media query in styles.css
const narrowQuery = () => window.matchMedia(NARROW)
const subscribe = (change: () => void) => {
  const q = narrowQuery()
  q.addEventListener('change', change)
  return () => q.removeEventListener('change', change)
}

/** True when the screen is too narrow for side by side. */
export const useNarrow = () => useSyncExternalStore(subscribe, () => narrowQuery().matches)

/** True when Map + 3D shows the map above the 3D view. */
export function useStacked() {
  const narrow = useNarrow()
  const stacked = useStore((s) => s.stacked)
  return narrow || stacked
}

/** The same as useStacked, outside React. */
export const isStacked = () => narrowQuery().matches || useStore.getState().stacked

export const PANEL = { left: 300, right: 350, gap: 12 } // same as --left, --right and --gap in styles.css

/** Screen space that the open panels cover, for one view. */
export function covered(view: View, leftOpen: boolean, rightOpen: boolean, part: 'map' | '3d') {
  const left = leftOpen ? PANEL.left + PANEL.gap * 2 : 0
  const right = rightOpen ? PANEL.right + PANEL.gap * 2 : 0
  // Both panels start at the top, so in the split view they both cover the map.
  if (view === 'split' && part === '3d') return { left: 0, right }
  return { left, right }
}
