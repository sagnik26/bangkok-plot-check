import { useRef } from 'react'
import { isStacked as stacked } from '../state/layout'

// Side by side, the bar must stay clear of the floating panels, or the user cannot grab it again.
const LIMITS = { sideBySide: [0.3, 0.7], stacked: [0.2, 0.8] } as const
export const SPLIT_KEY = 'bpc-split'
const limits = () => LIMITS[stacked() ? 'stacked' : 'sideBySide']
const clamp = (v: number) => {
  const [min, max] = limits()
  return Math.min(max, Math.max(min, v))
}

/** Keep a split inside the limits of the current layout. */
export const clampSplit = (v: number) => clamp(v)

export function savedSplit(): number {
  const v = Number(localStorage.getItem(SPLIT_KEY))
  return v > 0 && v < 1 ? clamp(v) : 0.5
}

/**
 * The bar between the map and the 3D view in Map + 3D.
 * Drag it, or focus it and use the arrow keys. Double-click resets it to the middle.
 */
export function SplitHandle({ split, onChange }: { split: number; onChange: (split: number) => void }) {
  // Read at each event: the layout can change between two drags.
  const ref = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const save = (v: number) => {
    onChange(v)
    localStorage.setItem(SPLIT_KEY, String(v))
  }

  const move = (event: React.PointerEvent) => {
    if (!dragging.current || !ref.current) return
    const box = ref.current.parentElement!.getBoundingClientRect()
    save(clamp(stacked() ? (event.clientY - box.top) / box.height : (event.clientX - box.left) / box.width))
  }

  const key = (event: React.KeyboardEvent) => {
    const back = stacked() ? 'ArrowUp' : 'ArrowLeft'
    const forward = stacked() ? 'ArrowDown' : 'ArrowRight'
    if (event.key === back) save(clamp(split - 0.05))
    else if (event.key === forward) save(clamp(split + 0.05))
    else if (event.key === 'Home') save(0.5)
    else return
    event.preventDefault()
  }

  return (
    <div
      ref={ref}
      className="split-handle"
      role="separator"
      aria-label="Resize the map and the 3D view"
      aria-valuemin={limits()[0] * 100}
      aria-valuemax={limits()[1] * 100}
      aria-valuenow={Math.round(split * 100)}
      tabIndex={0}
      title="Drag to resize the map and the 3D view. Double-click to reset."
      onPointerDown={(e) => {
        dragging.current = true
        // Keep the drag when the pointer passes over the map or the 3D canvas.
        try {
          ref.current?.setPointerCapture(e.pointerId)
        } catch {
          // No active pointer with this id (for example a scripted event). The drag still works over the bar.
        }
      }}
      onPointerMove={move}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
      onDoubleClick={() => save(0.5)}
      onKeyDown={key}
    >
      <span aria-hidden />
    </div>
  )
}
