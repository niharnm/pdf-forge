import { useCallback, useEffect, useRef, useState } from 'react'
import { useEditor } from './store/editorStore'
import { importFiles } from './lib/importers'
import type { Tool } from './types'
import TopBar from './components/TopBar'
import Toolbar from './components/Toolbar'
import Sidebar from './components/Sidebar'
import Canvas from './components/Canvas'
import PropertiesPanel from './components/PropertiesPanel'
import ExportDialog from './components/ExportDialog'
import { IconShield, IconUpload, IconX } from './components/icons'

const TOOL_KEYS: Record<string, Tool> = {
  v: 'select',
  h: 'pan',
  p: 'pen',
  m: 'highlighter',
  r: 'rect',
  o: 'ellipse',
  l: 'line',
  a: 'arrow',
  t: 'text',
  i: 'image',
  s: 'signature',
  w: 'cleanup',
  e: 'eraser',
}

const LAUNCH_TOOL_STATUS: Partial<Record<Tool, string>> = {
  text: 'Fill mode: click the PDF where text should go.',
  signature: 'Signature mode: click the PDF where the signature should go.',
  cleanup: 'Cleanup mode: drag white patches over PDF content or use the watermark presets.',
}

export default function App() {
  const fileRef = useRef<HTMLInputElement>(null)
  const [showExport, setShowExport] = useState(false)
  const [legal, setLegal] = useState<'terms' | 'privacy' | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [importing, setImporting] = useState(false)
  const [warnings, setWarnings] = useState<string[]>([])

  const pages = useEditor((s) => s.pages)
  const status = useEditor((s) => s.status)
  const current = useEditor((s) => s.current)
  const totalPages = pages.length

  // First-run: start with a blank page so the canvas is usable immediately.
  useEffect(() => {
    if (useEditor.getState().pages.length === 0) useEditor.getState().newBlankDocument()
  }, [])

  useEffect(() => {
    const launchTool = new URLSearchParams(window.location.search).get('tool')
    if (!launchTool || !Object.prototype.hasOwnProperty.call(LAUNCH_TOOL_STATUS, launchTool)) return
    const tool = launchTool as Tool
    const st = useEditor.getState()
    st.setTool(tool)
    st.setStatus(LAUNCH_TOOL_STATUS[tool] ?? 'Ready')
  }, [])

  const handleFiles = useCallback(async (files: File[], append: boolean) => {
    if (!files.length) return
    setImporting(true)
    useEditor.getState().setStatus(`Importing ${files.length} file(s)…`)
    try {
      const doc = await importFiles(files)
      if (doc.pages.length === 0) {
        setWarnings(['No pages could be produced from the selected file(s).'])
      } else {
        useEditor.getState().loadDocument(doc, append)
        setWarnings(doc.warnings)
      }
    } catch (e) {
      setWarnings([`Import failed: ${(e as Error).message}`])
    } finally {
      setImporting(false)
    }
  }, [])

  const openPicker = useCallback(() => fileRef.current?.click(), [])

  // keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      const st = useEditor.getState()
      const mod = e.ctrlKey || e.metaKey

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        e.shiftKey ? st.redo() : st.undo()
        return
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        st.redo()
        return
      }
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault()
        st.selectAllOnPage()
        return
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        st.duplicateSelection()
        return
      }
      if (mod && e.key.toLowerCase() === 'e') {
        e.preventDefault()
        setShowExport(true)
        return
      }
      if (mod && e.key.toLowerCase() === 'o') {
        e.preventDefault()
        openPicker()
        return
      }
      if (mod && e.key === '0') {
        e.preventDefault()
        ;(window as any).__pdfForgeFit?.()
        return
      }
      if (mod) return

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (st.selectedIds.length) {
          e.preventDefault()
          st.removeObjects(st.selectedIds)
        }
        return
      }
      if (e.key === 'Escape') {
        st.clearSelection()
        return
      }
      if ((e.key === '+' || e.key === '=') && !e.shiftKey) {
        st.setZoom(st.zoom * 1.2)
        return
      }
      if (e.key === '-') {
        st.setZoom(st.zoom / 1.2)
        return
      }
      // nudge selection
      if (st.selectedIds.length && e.key.startsWith('Arrow')) {
        e.preventDefault()
        const d = e.shiftKey ? 10 : 1
        const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0
        const dy = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0
        const before = st.snapshot()
        useEditor.setState((prev) => ({
          objects: prev.objects.map((o) =>
            st.selectedIds.includes(o.id) ? nudge(o, dx, dy) : o,
          ),
        }))
        st.commit(before)
        return
      }
      // page navigation
      if (e.key === 'PageDown') {
        st.setCurrent(st.current + 1)
        return
      }
      if (e.key === 'PageUp') {
        st.setCurrent(st.current - 1)
        return
      }

      const tool = TOOL_KEYS[e.key.toLowerCase()]
      if (tool) st.setTool(tool)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openPicker])

  useEffect(() => {
    const commands: Record<string, () => void> = {
      'new-document': () => useEditor.getState().newBlankDocument(),
      'open-file': openPicker,
      export: () => setShowExport(true),
      undo: () => useEditor.getState().undo(),
      redo: () => useEditor.getState().redo(),
      'zoom-in': () => {
        const st = useEditor.getState()
        st.setZoom(st.zoom * 1.2)
      },
      'zoom-out': () => {
        const st = useEditor.getState()
        st.setZoom(st.zoom / 1.2)
      },
      fit: () => (window as any).__pdfForgeFit?.(),
    }

    const cleanup = Object.entries(commands).map(([name, handler]) => {
      const eventName = `pdf-forge:${name}`
      window.addEventListener(eventName, handler)
      return () => window.removeEventListener(eventName, handler)
    })

    ;(window as any).__pdfForgeCommands = Object.fromEntries(
      Object.entries(commands).map(([name, handler]) => [name, handler]),
    )

    return () => {
      cleanup.forEach((off) => off())
      delete (window as any).__pdfForgeCommands
    }
  }, [openPicker])

  return (
    <div
      className="flex h-full w-full flex-col bg-ink-950"
      onDragOver={(e) => {
        e.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDragOver(false)
        const files = Array.from(e.dataTransfer.files)
        if (files.length) handleFiles(files, useEditor.getState().pages.length > 1)
      }}
    >
      <NoSignupBar />
      <TopBar onOpen={openPicker} onExport={() => setShowExport(true)} />

      <div className="flex min-h-0 flex-1">
        <Toolbar />
        <Sidebar />
        <main className="relative min-w-0 flex-1">
          <Canvas />
        </main>
        <PropertiesPanel />
      </div>

      {/* status bar */}
      <footer className="flex h-7 items-center justify-between border-t border-ink-700 bg-ink-850 px-4 text-[11px] text-ink-400">
        <span>{importing ? 'Importing…' : status}</span>
        <div className="flex items-center gap-3">
          <button className="hover:text-ink-100" onClick={() => setLegal('terms')}>Terms</button>
          <button className="hover:text-ink-100" onClick={() => setLegal('privacy')}>Privacy</button>
          <span className="tabular-nums">
            {totalPages > 0 ? `Page ${current + 1} / ${totalPages}` : 'No document'}
          </span>
        </div>
      </footer>

      <input
        ref={fileRef}
        type="file"
        multiple
        className="hidden"
        accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.bmp,.svg,.txt,.md,.markdown,.csv,.json,.docx,.html,image/*,text/*"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = ''
          handleFiles(files, useEditor.getState().pages.length > 1)
        }}
      />

      {showExport && <ExportDialog onClose={() => setShowExport(false)} />}
      {legal && <LegalDialog kind={legal} onClose={() => setLegal(null)} />}

      {dragOver && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-ink-950/80 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-forge px-16 py-12 text-forge">
            <IconUpload width={40} height={40} />
            <p className="text-lg font-semibold">Drop files to import</p>
            <p className="text-sm text-ink-300">PDF · images · SVG · text · Markdown · DOCX</p>
          </div>
        </div>
      )}

      {importing && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink-950/60">
          <div className="flex items-center gap-3 rounded-xl border border-ink-700 bg-ink-850 px-6 py-4 shadow-panel">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-forge/30 border-t-forge" />
            <span className="text-sm">Importing &amp; rendering…</span>
          </div>
        </div>
      )}

      {warnings.length > 0 && (
        <div className="fixed bottom-10 left-1/2 z-40 w-[28rem] max-w-[90vw] -translate-x-1/2 animate-pop rounded-xl border border-amber-500/40 bg-ink-850 p-4 shadow-panel">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-sm font-semibold text-amber-400">Heads up</span>
            <button className="text-ink-400 hover:text-ink-100" onClick={() => setWarnings([])}>
              <IconX width={16} height={16} />
            </button>
          </div>
          <ul className="list-disc space-y-1 pl-4 text-xs text-ink-300">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function LegalDialog({ kind, onClose }: { kind: 'terms' | 'privacy'; onClose: () => void }) {
  const isPrivacy = kind === 'privacy'
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div
        className="animate-pop max-h-[86vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-ink-700 bg-ink-850 p-6 shadow-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{isPrivacy ? 'Privacy Policy' : 'Terms of Service'}</h2>
          <button className="tool-btn h-8 w-8" onClick={onClose} title="Close">
            <IconX />
          </button>
        </div>
        {isPrivacy ? <PrivacyContent /> : <TermsContent />}
        <div className="mt-5 border-t border-ink-700 pt-4 text-xs text-ink-400">
          Questions? Email{' '}
          <a className="text-forge hover:text-forge-soft" href="mailto:nihar.manchikalapudi@gmail.com">
            nihar.manchikalapudi@gmail.com
          </a>
          .
        </div>
      </div>
    </div>
  )
}

function TermsContent() {
  return (
    <div className="space-y-3 text-sm leading-relaxed text-ink-300">
      <p>PDF Forge is provided as a self-serve document editing tool. Use it only for documents you own or have permission to edit, sign, clean up, or export.</p>
      <p>You are responsible for reviewing exported files before sharing or relying on them. PDF Forge does not provide legal, tax, compliance, or professional advice.</p>
      <p>Electronic signatures, typed signatures, and uploaded signatures are provided as visual signing tools. Whether a signature is legally effective depends on the document, parties, jurisdiction, and surrounding facts.</p>
      <p>The app is provided as-is, without warranties. To the fullest extent permitted by law, PDF Forge is not liable for lost documents, incorrect exports, or downstream use of edited files.</p>
    </div>
  )
}

function PrivacyContent() {
  return (
    <div className="space-y-3 text-sm leading-relaxed text-ink-300">
      <p>PDF Forge is designed to process files locally in your browser or app session. No sign-up is required.</p>
      <p>The app does not intentionally upload, store, sell, or share your PDFs. If you use a hosted version, the hosting provider may receive normal technical logs such as IP address, browser metadata, and request timing.</p>
      <p>Files and edits may remain in browser memory while the app is open. Download exported files you want to keep before closing the app.</p>
      <p>If you email support, your email address and message are used to respond to your question. Do not send sensitive documents by email unless you are comfortable doing so.</p>
    </div>
  )
}

function NoSignupBar() {
  return (
    <div className="flex h-8 items-center justify-center border-b border-forge/20 bg-forge/10 px-3 text-[11px] font-medium text-forge">
      <div className="flex min-w-0 items-center gap-2">
        <IconShield width={14} height={14} className="shrink-0" />
        <span className="truncate">
          No sign-up required. Files stay in your browser. Clean up, annotate, and export when ready.
        </span>
      </div>
    </div>
  )
}

function nudge(o: any, dx: number, dy: number) {
  if (o.type === 'path' || o.type === 'highlight')
    return { ...o, points: o.points.map((p: any) => ({ x: p.x + dx, y: p.y + dy })) }
  if (o.type === 'line' || o.type === 'arrow')
    return { ...o, x1: o.x1 + dx, y1: o.y1 + dy, x2: o.x2 + dx, y2: o.y2 + dy }
  return { ...o, x: o.x + dx, y: o.y + dy }
}
