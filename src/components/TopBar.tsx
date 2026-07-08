import { useEditor } from '../store/editorStore'
import {
  IconCleanup,
  IconDownload,
  IconFile,
  IconFit,
  IconLogo,
  IconPlus,
  IconRedo,
  IconSignature,
  IconUndo,
  IconUpload,
  IconZoomIn,
  IconZoomOut,
} from './icons'

export default function TopBar({
  onOpen,
  onExport,
}: {
  onOpen: () => void
  onExport: () => void
}) {
  const fileName = useEditor((s) => s.fileName)
  const setFileName = useEditor((s) => s.setFileName)
  const undo = useEditor((s) => s.undo)
  const redo = useEditor((s) => s.redo)
  const past = useEditor((s) => s.past.length)
  const future = useEditor((s) => s.future.length)
  const zoom = useEditor((s) => s.zoom)
  const setZoom = useEditor((s) => s.setZoom)
  const newBlank = useEditor((s) => s.newBlankDocument)
  const setTool = useEditor((s) => s.setTool)
  const setStatus = useEditor((s) => s.setStatus)
  const hasDoc = useEditor((s) => s.pages.length > 0)

  const fit = () => (window as any).__pdfForgeFit?.()

  return (
    <header className="flex h-12 items-center gap-3 border-b border-ink-700 bg-ink-850 px-3">
      <div className="flex items-center gap-2 pr-1">
        <IconLogo width={24} height={24} />
        <span className="select-none text-sm font-semibold tracking-tight">
          PDF<span className="text-forge">Forge</span>
        </span>
      </div>

      <div className="mx-1 h-6 w-px bg-ink-700" />

      <button className="btn btn-ghost" onClick={() => newBlank()} title="New blank document">
        <IconPlus width={16} height={16} /> New
      </button>
      <button className="btn btn-ghost" onClick={onOpen} title="Open file (Ctrl+O)">
        <IconUpload width={16} height={16} /> Open
      </button>
      <button
        className="btn btn-ghost"
        onClick={() => {
          setTool('signature')
          setStatus('Signature mode: click the PDF where the signature should go.')
        }}
        disabled={!hasDoc}
        title="Sign PDF (S)"
      >
        <IconSignature width={16} height={16} /> Sign
      </button>
      <button
        className="btn btn-ghost"
        onClick={() => {
          setTool('cleanup')
          setStatus('Cleanup mode: drag white patches over PDF content or use the watermark presets.')
        }}
        disabled={!hasDoc}
        title="Cleanup / whiteout (W)"
      >
        <IconCleanup width={16} height={16} /> Cleanup
      </button>

      <div className="mx-1 h-6 w-px bg-ink-700" />

      {/* file name */}
      <div className="flex items-center gap-1.5 text-ink-300">
        <IconFile width={15} height={15} />
        <input
          aria-label="Document name"
          className="w-40 rounded bg-transparent px-1 py-0.5 text-sm text-ink-100 outline-none hover:bg-ink-800 focus:bg-ink-800"
          value={fileName}
          onChange={(e) => setFileName(e.target.value)}
          spellCheck={false}
        />
      </div>

      <div className="mx-1 h-6 w-px bg-ink-700" />

      <button className="tool-btn h-8 w-8" onClick={undo} disabled={!past} title="Undo (Ctrl+Z)">
        <IconUndo width={16} height={16} className={past ? '' : 'opacity-30'} />
      </button>
      <button className="tool-btn h-8 w-8" onClick={redo} disabled={!future} title="Redo (Ctrl+Y)">
        <IconRedo width={16} height={16} className={future ? '' : 'opacity-30'} />
      </button>

      <div className="ml-auto flex items-center gap-1">
        <button className="tool-btn h-8 w-8" onClick={() => setZoom(zoom / 1.2)} title="Zoom out">
          <IconZoomOut width={16} height={16} />
        </button>
        <button
          className="min-w-[3.5rem] rounded px-1 py-1 text-center text-xs tabular-nums text-ink-200 hover:bg-ink-700"
          onClick={fit}
          title="Reset zoom to fit"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button className="tool-btn h-8 w-8" onClick={() => setZoom(zoom * 1.2)} title="Zoom in">
          <IconZoomIn width={16} height={16} />
        </button>
        <button className="tool-btn h-8 w-8" onClick={fit} title="Fit to window (Ctrl+0)">
          <IconFit width={16} height={16} />
        </button>
      </div>

      <div className="mx-1 h-6 w-px bg-ink-700" />

      <button className="btn btn-primary" onClick={onExport} disabled={!hasDoc} title="Export (Ctrl+E)">
        <IconDownload width={16} height={16} /> Export
      </button>
    </header>
  )
}
