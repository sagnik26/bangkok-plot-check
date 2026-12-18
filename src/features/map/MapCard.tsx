/**
 * The card on the map that says what is missing. It never hides a corner of the plot:
 * it takes a free place, or folds to a small button. The user can close it and open it again.
 */
import type { Map as MapLibre } from 'maplibre-gl'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { guideTitle, PlotGuide, useGuide } from '../../components/PlotGuide'
import { covered, useShownView } from '../../state/layout'
import { useStore } from '../../state/store'
import { freePlace, lowPlace, project, type Box } from './placement'

const same = (a: Box | null, b: Box | null) => a === b || (!!a && !!b && a.left === b.left && a.top === b.top)

export function MapCard({ map, compact }: { map: MapLibre; compact: boolean }) {
  const guide = useGuide()
  const { plot, leftOpen, rightOpen } = useStore()
  const view = useShownView()
  const card = useRef<HTMLDivElement>(null)
  const chip = useRef<HTMLButtonElement>(null)
  /** auto: open if there is a free place. open and closed: the choice of the user. */
  const [choice, setChoice] = useState<'auto' | 'open' | 'closed'>('auto')
  const [cardAt, setCardAt] = useState<Box | null>(null)
  const [chipAt, setChipAt] = useState<Box | null>(null)
  const problem = guide?.steps.find((x) => x.state !== 'ok')
  const message = problem ? `${guideTitle(guide!)}. ${problem.help ?? problem.label}` : ''

  // A new problem is a new message: show it again.
  useEffect(() => setChoice('auto'), [problem?.label, problem?.state])

  const place = useCallback(() => {
    const canvas = map.getCanvas()
    const screen = { width: canvas.clientWidth, height: canvas.clientHeight, ...covered(view, leftOpen, rightOpen, 'map', canvas.clientHeight) }
    const corners = plot ? project(map, plot) : []
    const size = (el: HTMLElement | null) => ({ width: el?.offsetWidth ?? 0, height: el?.offsetHeight ?? 0 })
    const c = size(card.current), b = size(chip.current)
    const nextCard = freePlace(c, screen, corners) ?? (choice === 'open' ? lowPlace(c, screen) : null)
    const nextChip = freePlace(b, screen, corners) ?? lowPlace(b, screen)
    setCardAt((old) => (same(old, nextCard) ? old : nextCard))
    setChipAt((old) => (same(old, nextChip) ? old : nextChip))
  }, [map, plot, leftOpen, rightOpen, view, choice])

  useLayoutEffect(place)
  useEffect(() => {
    map.on('moveend', place)
    map.on('resize', place)
    return () => {
      map.off('moveend', place)
      map.off('resize', place)
    }
  }, [map, place])

  if (!guide) return null
  const open = guide.ready || (choice !== 'closed' && cardAt !== null)
  const at = (b: Box | null): React.CSSProperties => (b ? { left: b.left, top: b.top } : { left: 0, top: 0 })
  // Both stay in the page, because the place depends on their size. Only one shows.
  return (
    <>
      <div ref={card} className="map-guide" style={{ ...at(cardAt), visibility: open ? 'visible' : 'hidden' }} inert={!open}>
        <PlotGuide compact={compact} onClose={() => setChoice('closed')} />
      </div>
      {!guide.ready && (
        <button ref={chip} className={`map-chip ${problem?.state === 'bad' ? 'warn' : ''}`} style={{ ...at(chipAt), visibility: open ? 'hidden' : 'visible' }}
          onClick={() => setChoice('open')} title="Show the message again">
          {guideTitle(guide)} <span aria-hidden>▴</span>
        </button>
      )}
      {/* A closed card is silent, so a screen reader gets the message from here. */}
      <p className="sr-only" role="status">{open ? '' : message}</p>
    </>
  )
}
