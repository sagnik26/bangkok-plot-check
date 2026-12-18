import { useSyncExternalStore } from 'react'
import { PHONE, useStore, type View } from './store'

/** Below this width the panels sit beside or below the views, and Map + 3D always stacks. */
const NARROW = '(max-width: 1279px)' // same as the media query in styles.css

const matches = (query: string) => window.matchMedia(query).matches
function useMedia(query: string) {
  return useSyncExternalStore(
    (change) => {
      const q = window.matchMedia(query)
      q.addEventListener('change', change)
      return () => q.removeEventListener('change', change)
    },
    () => matches(query),
  )
}

/** True on a phone or a tablet, and in a small window. */
export const useNarrow = () => useMedia(NARROW)
/** True on a phone: one view at a time, and the panels open as a sheet from the bottom. */
export const usePhone = () => useMedia(PHONE)

/** True when Map + 3D shows the map above the 3D view. */
export function useStacked() {
  const narrow = useNarrow()
  const stacked = useStore((s) => s.stacked)
  return narrow || stacked
}

/** The same as useStacked, outside React. */
export const isStacked = () => matches(NARROW) || useStore.getState().stacked

/** The view on the screen. A phone has no room for two views, so Map + 3D shows the map. */
export function useShownView(): View {
  const view = useStore((s) => s.view)
  const phone = usePhone()
  return phone && view === 'split' ? 'map' : view
}

export const PANEL = { left: 300, right: 350, gap: 12 } // same as --left, --right and --gap in styles.css
/** Height of an open sheet on a phone, as a share of the space for the views. Same as styles.css. */
export const SHEET = 0.56

export type Covered = { left: number; right: number; bottom: number }

/** Screen space that the open panels cover, for one view of this height. */
export function covered(view: View, leftOpen: boolean, rightOpen: boolean, part: 'map' | '3d', height = 0): Covered {
  const none = { left: 0, right: 0, bottom: 0 }
  if (matches(PHONE)) return leftOpen || rightOpen ? { ...none, bottom: Math.round(height * SHEET) } : none
  // On a tablet the panels are outside the views.
  if (matches(NARROW)) return none
  const left = leftOpen ? PANEL.left + PANEL.gap * 2 : 0
  const right = rightOpen ? PANEL.right + PANEL.gap * 2 : 0
  // Both panels start at the top, so in the split view they both cover the map.
  if (view === 'split' && part === '3d') return { left: 0, right, bottom: 0 }
  return { left, right, bottom: 0 }
}
