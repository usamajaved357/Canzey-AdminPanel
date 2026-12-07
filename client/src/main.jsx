import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { installSessionGuards } from './utils/session'

// Expired or rejected admin logins go back to the sign-in page.
installSessionGuards()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
