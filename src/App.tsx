import { useState } from 'react'
import '/project-logo.png'
import './App.css'
import Admin from './admin.tsx'

function App() {
  const [showAdmin, setShowAdmin] = useState(false)
  return (
      <div className="app">
        <h1>Hello, Welcome to Project management site</h1>
        <footer className="footer">
          <hr></hr>
          <div className="footer-content">
            <p>© 2024 Residential Project Control. All rights reserved.</p>
            <a onClick={() => setShowAdmin(!showAdmin)}>manage</a>
            {showAdmin && <Admin  onClose={() => setShowAdmin(false)} />}
          </div>
        </footer>
      </div>
  )
}

export default App
