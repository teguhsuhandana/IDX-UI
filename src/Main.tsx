import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'

const s = document.createElement('script')
s.src = 'https://' + 'cdn.' + 'tailwindcss.com'
document.head.appendChild(s)

createRoot(document.getElementById('root')!).render(<App />)
