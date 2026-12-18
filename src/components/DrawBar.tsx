/** Finish, Undo and Cancel for a phone or a tablet, where there is no Backspace or Escape key. */
import { useStore } from '../state/store'

export function DrawBar() {
  const { drawing, finishDrawing, undoPoint, cancelDrawing } = useStore()
  if (!drawing) return null
  return (
    <div className="draw-bar" role="toolbar" aria-label="Draw the plot">
      <button className="primary" disabled={drawing.length < 3} onClick={finishDrawing}>Finish</button>
      <button disabled={!drawing.length} onClick={undoPoint}>Undo</button>
      <button onClick={cancelDrawing}>Cancel</button>
    </div>
  )
}
