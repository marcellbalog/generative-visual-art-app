import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import './index.css'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { OutputApp } from './app/OutputApp'
import { isOutputLocation } from './features/output/channel'

const container = document.getElementById('root')
if (!container) throw new Error('Root element not found')

createRoot(container).render(isOutputLocation() ? <OutputApp /> : <App />)
