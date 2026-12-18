import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { startSolver } from './state/solver'
import { startSurroundings } from './state/surroundings'
import './app/styles.css'

startSolver()
startSurroundings()
createRoot(document.getElementById('root')!).render(<App />)
