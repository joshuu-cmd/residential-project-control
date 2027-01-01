import { useState } from 'react'
import '/project-logo.png'
import './App.css'
import Admin from './admin.tsx'

function App() {
  const [showAdmin, setShowAdmin] = useState(false)
  const [adminValue, setAdminValue] = useState("");
  return (
      <div className="app">
        <h1>Hello, Welcome to Project management site</h1>
        <p>Your entered: {adminValue}</p>
        <footer className="footer">
          <hr></hr>
          <div className="footer-content">
            <p>© 2024 Residential Project Control. All rights reserved.</p>
            <a onClick={() => setShowAdmin(!showAdmin)}>manage</a>
            {showAdmin && <Admin value={adminValue} onValueChange={setAdminValue} />}
          </div>
        </footer>
      </div>
  )
}

export default App
