import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { DashboardApp } from './DashboardApp'
import '../styles.css'

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('Dashboard root element was not found.')
}

createRoot(rootElement).render(
  <StrictMode>
    <DashboardApp />
  </StrictMode>,
)
