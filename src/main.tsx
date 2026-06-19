import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { useEditor } from './store/editorStore'
import { exportDocument } from './lib/exporters'
import { importFiles } from './lib/importers'

// Expose a tiny test surface for end-to-end automation (harmless; read-only handles).
;(window as any).__pdfForge = { store: useEditor, exportDocument, importFiles }

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
