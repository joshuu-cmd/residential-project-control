import { useState } from 'react'
import './App.css'
import AdminPanel from './pages/AdminPanel'
import PublicDashboard from './pages/PublicDashboard'

function App() {
  const [showAdmin, setShowAdmin] = useState(false)
  const [dashboardVersion, setDashboardVersion] = useState(0)

  function closeAdmin() {
    setShowAdmin(false)
    setDashboardVersion((version) => version + 1)
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="/" aria-label="Residential Project Control home">
          <img src="/project-logo.png" alt="" />
          <span>Residential Project Control</span>
        </a>
        <button className="button button-outline" onClick={() => setShowAdmin(true)}>
          Admin sign in
        </button>
      </header>

      <main>
        <PublicDashboard key={dashboardVersion} />
      </main>

      <footer className="site-footer">
        <span>Residential Project Control</span>
        <span>Project updates and site records</span>
      </footer>

      {showAdmin && <AdminPanel onClose={closeAdmin} />}
    </div>
  )
}

export default App
