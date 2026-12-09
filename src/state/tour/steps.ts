/**
 * Steps of the guide that opens on the first visit. Plain data and logic, no React:
 * the tests check when each step moves on.
 */

/** What the guide needs to know about the page. */
export type GuideContext = {
  drawing: boolean
  /** Points in the drawing in progress. */
  drawingPoints: number
  hasPlot: boolean
  /** The plot outline is valid and fully inside ย.9. */
  plotReady: boolean
  /** Why the plot cannot be used, if it cannot. */
  plotProblem: string | null
  roads: number
  roadSearch: 'idle' | 'searching' | 'found' | 'none' | 'failed'
  /** Main limit sentence of the result, if there is a result. */
  limit: string | null
  passingDesigns: number
  type: 'condo' | 'office'
}

export type Target = 'draw' | 'map' | 'roads' | 'building' | 'results' | 'scene' | 'checklist' | 'rules' | 'left'

/** Page settings that a step needs before it can show its target. */
export type Setup = {
  view?: 'map' | 'split' | '3d'
  leftOpen?: boolean
  rightOpen?: boolean
  /** Move the map to show where zone ย.9 ends. */
  showZone?: boolean
  /** Move the map to the area where the guide asks the user to draw. */
  showArea?: boolean
  openChecklist?: boolean
}

export type Step = {
  id: string
  /** null: a card in the middle of the screen. */
  target: Target | null
  /** 'inside': the card sits inside a large target, for example the map. */
  placement?: 'side' | 'inside'
  title: string
  body: (c: GuideContext) => string
  /** 'do' steps wait for an action. 'look' steps have Next. */
  kind: 'do' | 'look'
  /** For 'do' steps: the action is complete. */
  done?: (c: GuideContext) => boolean
  /** Next is possible. 'look' steps: default always. 'do' steps: default never. */
  canNext?: (c: GuideContext) => boolean
  /** Go back one step, for example when the user cancels the drawing. */
  back?: (c: GuideContext) => boolean
  /** Text of the small link that leaves the step without the action. */
  skipLabel?: string
  setup?: Setup
}

export const STEPS: Step[] = [
  {
    id: 'welcome',
    target: null,
    title: 'What can you build on this plot?',
    body: () =>
      'Draw a plot in Bangkok zone ย.9. The tool shows the rules that apply, the space that the building can fill in 3D, and designs that pass each rule.',
    kind: 'look',
    setup: { view: 'map', leftOpen: true, rightOpen: true, showZone: true },
  },
  {
    id: 'zone',
    target: 'map',
    placement: 'inside',
    title: 'Find zone ย.9',
    body: () => 'The brown areas are zone ย.9. The tool has the rules for these areas only. Zoom in on a brown area to draw your plot there.',
    kind: 'look',
    setup: { view: 'map', showZone: true },
  },
  {
    id: 'draw',
    target: 'draw',
    title: 'Start a plot',
    body: () => 'The green plot on the map is in zone ย.9 and faces two roads. Click the pulsing dot 1 on the map, or "Draw a plot", then click the corners in order.',
    kind: 'do',
    done: (c) => c.drawing,
    // A replay of the guide with a usable plot can keep that plot.
    canNext: (c) => c.plotReady,
    setup: { view: 'map', leftOpen: true, showArea: true },
  },
  {
    id: 'corners',
    target: 'map',
    placement: 'inside',
    title: 'Click each corner',
    body: (c) => {
      if (c.drawing) {
        if (c.drawingPoints === 0) return 'Click corner 1 of the green plot on the map. Each corner must stay inside the dotted line around it.'
        if (c.drawingPoints < 4) return `Good. Now click corner ${c.drawingPoints + 1}.`
        return 'Click corner 1 again, or double-click, to finish the plot. Backspace removes the last corner.'
      }
      return c.plotProblem ? `${c.plotProblem} Click "Draw again" in the left panel.` : 'Checking the plot…'
    },
    kind: 'do',
    done: (c) => !c.drawing && c.plotReady,
    back: (c) => !c.drawing && !c.hasPlot,
    skipLabel: 'Use the green plot instead',
  },
  {
    id: 'roads',
    target: 'roads',
    title: 'Check the roads',
    body: (c) => {
      if (c.roadSearch === 'searching') return 'Looking for roads next to the plot in the map data…'
      if (!c.roads)
        return 'The map data shows no public road next to the plot. Click the plot edge on the map that faces a road. It turns orange.'
      return 'Orange edges face a road. We guessed them from the map data. Click an edge on the map to add or remove a road. Enter the real width of each road: the width changes the setbacks, the height limit and the size of the building.'
    },
    kind: 'look',
    canNext: (c) => c.roads > 0,
    skipLabel: 'Use the green plot instead',
    setup: { leftOpen: true },
  },
  {
    id: 'building',
    target: 'building',
    title: 'Choose the building',
    body: () =>
      'A condo needs 30% of the plot as open space, and parking only for units of 60 m² or more. An office needs 10% open space and 1 parking space per 60 m² of office area.',
    kind: 'look',
    setup: { leftOpen: true },
  },
  {
    id: 'results',
    target: 'results',
    title: 'Read the result',
    body: (c) =>
      c.limit === null
        ? 'The result shows here when the plot has a road edge.'
        : `The large number is the floor area that you can build. "Why this size" names the rule that limits your plot most: ${c.limit} The chips show up to three designs: Biggest, More garden and Tower. ${
            c.passingDesigns ? `${c.passingDesigns} of them fit.` : 'None fits this plot. Try a larger plot or a wider road.'
          }`,
    kind: 'look',
    setup: { view: 'split', rightOpen: true },
  },
  {
    id: 'scene',
    target: 'scene',
    placement: 'inside',
    title: 'Look at it in 3D',
    body: () =>
      'Blue floors are the design. Grey floors are parking. The see-through shape is the space that the rules allow. Drag to turn, scroll to zoom, and point at any colour to see what it is.',
    kind: 'look',
    setup: { view: 'split' },
  },
  {
    id: 'checklist',
    target: 'checklist',
    title: 'Check each rule',
    body: () =>
      'Details has the checklist, the numbers, the floors and the rules. The checklist compares the design with each rule: what the rule needs, what the design has, and the clause. A red row fails.',
    kind: 'look',
    setup: { rightOpen: true, openChecklist: true },
  },
  {
    id: 'rules',
    target: 'rules',
    title: 'All rules in one place',
    body: () =>
      'Rules at the top left lists each rule of zone ย.9 with its source.',
    kind: 'look',
  },
  {
    id: 'next',
    target: 'left',
    title: 'Try changes',
    body: () =>
      'Drag a corner, change a road width or switch condo and office. Everything updates at once. The browser keeps your plot after a reload. "Tour" at the top right shows these steps again.',
    kind: 'look',
    setup: { leftOpen: true },
  },
]

export const stepIndex = (id: string) => STEPS.findIndex((s) => s.id === id)

/** Steps that show the green area where the user can draw. */
export const AREA_STEPS = ['draw', 'corners']

/** The drawn plot cannot be used: the guide replaces it with the suggested area. */
export function needsFix(index: number, c: GuideContext): boolean {
  return STEPS[index]?.id === 'corners' && !c.drawing && c.hasPlot && c.plotProblem !== null
}

/** The step to show next, given the current step and the page. */
export function advance(index: number, c: GuideContext): number {
  const step = STEPS[index]
  if (step.back?.(c)) return index - 1
  if (step.kind === 'do' && step.done?.(c)) return index + 1
  return index
}
