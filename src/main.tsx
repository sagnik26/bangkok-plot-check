import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { startSolver } from './state/solver'
import './app/styles.css'

startSolver()
createRoot(document.getElementById('root')!).render(<App />)
