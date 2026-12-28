import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

// Recruiter view is a separate, lightweight route: the 3D city app is only
// imported (and its heavy Three.js bundle only loaded) when NOT on /recruiter.
const isRecruiter = window.location.pathname.replace(/\/$/, '') === '/recruiter'

const App = lazy(() => import('./App'))
const Recruiter = lazy(() => import('./recruiter/Recruiter'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={null}>{isRecruiter ? <Recruiter /> : <App />}</Suspense>
  </StrictMode>,
)
