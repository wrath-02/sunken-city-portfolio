import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

// The résumé page is a separate, lightweight route: the 3D city app is only
// imported (and its heavy Three.js bundle only loaded) when NOT on /resume.
const isResume = window.location.pathname.replace(/\/$/, '') === '/resume'

const App = lazy(() => import('./App'))
const Recruiter = lazy(() => import('./recruiter/Recruiter'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={isResume ? null : <div className="shallows" />}>{isResume ? <Recruiter /> : <App />}</Suspense>
  </StrictMode>,
)
