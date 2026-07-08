import { useEffect, useMemo, useRef, useState } from 'react'
import { useEditor } from '../store/editorStore'
import type { ExportFormat, ExportOptions, ExportResult } from '../types'
import {
  exportDocument,
  previewExportFileName,
  sanitizeFileNameBase,
  triggerDownload,
} from '../lib/exporters'
import { formatBytes, parseSize } from '../lib/sizeTuner'
import { IconDownload, IconX } from './icons'

const FORMATS: { id: ExportFormat; label: string; note: string; raster: boolean }[] = [
  { id: 'pdf', label: 'PDF', note: 'Document', raster: true },
  { id: 'png', label: 'PNG', note: 'Lossless image', raster: true },
  { id: 'jpg', label: 'JPG', note: 'Compressed image', raster: true },
  { id: 'webp', label: 'WebP', note: 'Modern image', raster: true },
  { id: 'svg', label: 'SVG', note: 'Vector container', raster: false },
  { id: 'txt', label: 'TXT', note: 'Extracted text', raster: false },
]

const SIZE_PRESETS = [1, 5, 7, 10, 25]

const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  format: 'pdf',
  pageRange: 'all',
  customRange: '',
  sizeMode: 'auto',
  targetBytes: 7 * 1024 * 1024,
  quality: 0.85,
  scale: 1.5,
  vector: true,
  zip: false,
  flatten: true,
}

const EXPORT_SETTINGS_KEY = 'pdf-forge.export-settings.v1'

interface StoredExportSettings {
  opts: ExportOptions
  sizeText: string
  sizeUnit: 'MB' | 'KB'
}

function readExportSettings(): StoredExportSettings | null {
  try {
    const raw = localStorage.getItem(EXPORT_SETTINGS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredExportSettings>
    if (!parsed.opts || !parsed.sizeText || !parsed.sizeUnit) return null
    return {
      opts: { ...DEFAULT_EXPORT_OPTIONS, ...parsed.opts },
      sizeText: parsed.sizeText,
      sizeUnit: parsed.sizeUnit === 'KB' ? 'KB' : 'MB',
    }
  } catch {
    return null
  }
}

function writeExportSettings(settings: StoredExportSettings) {
  try {
    localStorage.setItem(EXPORT_SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // Non-blocking: export should work even when storage is unavailable.
  }
}

export default function ExportDialog({ onClose }: { onClose: () => void }) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const pages = useEditor((s) => s.pages)
  const objects = useEditor((s) => s.objects)
  const storeFileName = useEditor((s) => s.fileName)
  const setFileName = useEditor((s) => s.setFileName)
  const setStatus = useEditor((s) => s.setStatus)
  const current = useEditor((s) => s.current)
  const stored = useMemo(() => readExportSettings(), [])

  const [opts, setOpts] = useState<ExportOptions>(stored?.opts ?? DEFAULT_EXPORT_OPTIONS)
  const [fileBase, setFileBase] = useState(() => sanitizeFileNameBase(storeFileName, 'pdf-forge'))
  const [sizeText, setSizeText] = useState(stored?.sizeText ?? '7')
  const [sizeUnit, setSizeUnit] = useState<'MB' | 'KB'>(stored?.sizeUnit ?? 'MB')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [result, setResult] = useState<ExportResult | null>(null)
  const [error, setError] = useState('')

  const fmt = FORMATS.find((f) => f.id === opts.format)!
  const supportsTarget = ['pdf', 'png', 'jpg', 'webp'].includes(opts.format)
  const supportsVector = opts.format === 'pdf'
  const supportsFlatten = opts.format === 'png' || opts.format === 'webp'
  const hasCleanup = objects.some((o) => o.type === 'cleanup')
  const fallbackFileBase = useMemo(() => sanitizeFileNameBase(storeFileName, 'pdf-forge'), [storeFileName])
  const safeFileBase = useMemo(
    () => sanitizeFileNameBase(fileBase, fallbackFileBase),
    [fallbackFileBase, fileBase],
  )
  const finalFileName = useMemo(
    () => previewExportFileName(safeFileBase, opts, pages.length, current),
    [current, opts, pages.length, safeFileBase],
  )
  const editSummary = useMemo(() => {
    const text = objects.filter((o) => o.type === 'text').length
    const signatures = objects.filter((o) => o.type === 'signature').length
    const cleanup = objects.filter((o) => o.type === 'cleanup').length
    return { text, signatures, cleanup }
  }, [objects])

  const set = (patch: Partial<ExportOptions>) => setOpts((o) => ({ ...o, ...patch }))

  useEffect(() => {
    fileInputRef.current?.select()
  }, [])

  useEffect(() => {
    writeExportSettings({ opts, sizeText, sizeUnit })
  }, [opts, sizeText, sizeUnit])

  const targetBytes = useMemo(() => {
    const parsed = parseSize(`${sizeText}${sizeUnit}`)
    return parsed ?? 7 * 1024 * 1024
  }, [sizeText, sizeUnit])

  const run = async () => {
    setBusy(true)
    setError('')
    setResult(null)
    setProgress('Preparing…')
    try {
      const st = useEditor.getState()
      const effective: ExportOptions = {
        ...opts,
        targetBytes,
        sizeMode: supportsTarget ? opts.sizeMode : 'manual',
      }
      setFileName(safeFileBase)
      const res = await exportDocument(
        { pages: st.pages, objects: st.objects, fileName: safeFileBase, current: st.current },
        effective,
        (p) => setProgress(p.phase),
      )
      setResult(res)
      triggerDownload(res.blob, res.fileName)
      setStatus(`Exported ${res.fileName} · ${formatBytes(res.bytes)}`)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  return (
    <Modal onClose={onClose} title="Export">
      <div className="grid gap-5">
        <Field label="File name">
          <div className="rounded-lg border border-ink-700 bg-ink-800/60 p-3">
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                aria-label="Export file name"
                className="input min-w-0 flex-1"
                value={fileBase}
                onChange={(e) => setFileBase(e.target.value)}
                onBlur={() => setFileBase(safeFileBase)}
                spellCheck={false}
              />
              <span className="rounded-md border border-ink-700 bg-ink-850 px-2.5 py-1.5 text-xs font-medium text-ink-300">
                {finalFileName.split('.').pop()?.toUpperCase()}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3 text-xs">
              <span className="text-ink-400">Download name</span>
              <span
                aria-label="Final download name"
                className="max-w-[17rem] truncate rounded bg-ink-900 px-2 py-1 font-mono text-[11px] text-ink-100"
              >
                {finalFileName}
              </span>
            </div>
          </div>
        </Field>

        <div className="grid grid-cols-4 gap-2 rounded-lg border border-ink-700 bg-ink-900/50 p-2 text-center">
          <MiniStat label="Pages" value={String(pages.length)} />
          <MiniStat label="Text" value={String(editSummary.text)} />
          <MiniStat label="Sign" value={String(editSummary.signatures)} />
          <MiniStat label="Clean" value={String(editSummary.cleanup)} />
        </div>

        {/* format */}
        <Field label="Format">
          <div className="grid grid-cols-3 gap-2">
            {FORMATS.map((f) => (
              <button
                key={f.id}
                onClick={() => set({ format: f.id })}
                className={`rounded-lg border p-2.5 text-left transition-colors ${
                  opts.format === f.id
                    ? 'border-forge bg-forge/10'
                    : 'border-ink-700 bg-ink-800 hover:border-ink-500'
                }`}
              >
                <div className={`text-sm font-semibold ${opts.format === f.id ? 'text-forge' : 'text-ink-100'}`}>
                  {f.label}
                </div>
                <div className="text-[10px] text-ink-400">{f.note}</div>
              </button>
            ))}
          </div>
        </Field>

        {/* page range */}
        <Field label="Pages">
          <div className="flex items-center gap-2">
            <div className="seg flex-1">
              {(['all', 'current', 'custom'] as const).map((r) => (
                <div
                  key={r}
                  onClick={() => set({ pageRange: r })}
                  className={`seg-item ${opts.pageRange === r ? 'seg-item-active' : ''}`}
                >
                  {r === 'all' ? `All (${pages.length})` : r === 'current' ? 'Current' : 'Range'}
                </div>
              ))}
            </div>
            {opts.pageRange === 'custom' && (
              <input
                className="input w-28"
                placeholder="1-3,5"
                value={opts.customRange}
                onChange={(e) => set({ customRange: e.target.value })}
              />
            )}
          </div>
        </Field>

        {/* size control */}
        {fmt.raster && (
          <Field label="Output size">
            {supportsTarget ? (
              <div className="seg mb-3">
                <div
                  onClick={() => set({ sizeMode: 'auto' })}
                  className={`seg-item ${opts.sizeMode === 'auto' ? 'seg-item-active' : ''}`}
                >
                  Target size
                </div>
                <div
                  onClick={() => set({ sizeMode: 'manual' })}
                  className={`seg-item ${opts.sizeMode === 'manual' ? 'seg-item-active' : ''}`}
                >
                  Manual quality
                </div>
              </div>
            ) : (
              <p className="mb-2 text-xs text-ink-400">SVG uses the render scale below.</p>
            )}

            {supportsTarget && opts.sizeMode === 'auto' ? (
              <div className="rounded-lg border border-ink-700 bg-ink-800/60 p-3">
                <div className="mb-2 flex items-center gap-2">
                  <span className="text-xs text-ink-300">Keep file under</span>
                  <input
                    className="input w-20 text-right"
                    value={sizeText}
                    onChange={(e) => setSizeText(e.target.value.replace(/[^\d.]/g, ''))}
                  />
                  <div className="seg">
                    {(['MB', 'KB'] as const).map((u) => (
                      <div
                        key={u}
                        onClick={() => setSizeUnit(u)}
                        className={`seg-item px-2 ${sizeUnit === u ? 'seg-item-active' : ''}`}
                      >
                        {u}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SIZE_PRESETS.map((mb) => (
                    <button
                      key={mb}
                      onClick={() => {
                        setSizeText(String(mb))
                        setSizeUnit('MB')
                      }}
                      className={`rounded-md border px-2 py-0.5 text-xs ${
                        sizeText === String(mb) && sizeUnit === 'MB'
                          ? 'border-forge text-forge'
                          : 'border-ink-700 text-ink-300 hover:border-ink-500'
                      }`}
                    >
                      &lt;{mb}MB
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-ink-500">
                  Render scale &amp; compression are auto-tuned to fit the ceiling.
                </p>
              </div>
            ) : (
              <div className="space-y-3 rounded-lg border border-ink-700 bg-ink-800/60 p-3">
                {opts.format !== 'png' && (
                  <RangeRow
                    label="Quality"
                    min={0.2}
                    max={1}
                    step={0.05}
                    value={opts.quality}
                    display={`${Math.round(opts.quality * 100)}%`}
                    onChange={(v) => set({ quality: v })}
                  />
                )}
                <RangeRow
                  label="Resolution"
                  min={0.5}
                  max={4}
                  step={0.1}
                  value={opts.scale}
                  display={`${Math.round(opts.scale * 96)} dpi`}
                  onChange={(v) => set({ scale: v })}
                />
              </div>
            )}
          </Field>
        )}

        {/* toggles */}
        <div className="flex flex-wrap gap-2">
          {supportsVector && (
            <CheckChip
              label="Keep PDF text sharp"
              hint={hasCleanup ? 'Cleanup pages flatten' : 'Untouched pages stay vector'}
              checked={opts.vector}
              onChange={(v) => set({ vector: v })}
            />
          )}
          {supportsFlatten && (
            <CheckChip
              label="White background"
              hint="Flatten transparency"
              checked={opts.flatten}
              onChange={(v) => set({ flatten: v })}
            />
          )}
          <CheckChip
            label="Zip the export"
            hint="Bundle as .zip"
            checked={opts.zip}
            onChange={(v) => set({ zip: v })}
          />
        </div>

        {hasCleanup && opts.format === 'txt' && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
            Cleanup patches are visual. TXT export extracts source text and text overlays, so use PDF, PNG,
            JPG, or WebP for cleaned output.
          </div>
        )}

        {/* result / error */}
        {error && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
            {error}
          </div>
        )}
        {result && (
          <div className="rounded-lg border border-forge/40 bg-forge/10 p-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-forge">✓ {result.fileName}</span>
              <span className="tabular-nums text-ink-100">{formatBytes(result.bytes)}</span>
            </div>
            <div className="mt-1 text-xs text-ink-300">
              {result.pages} page{result.pages > 1 ? 's' : ''}
              {result.tuning && (
                <>
                  {' · '}
                  {result.tuning.hitTarget ? 'fit target' : 'smallest possible (over target)'} in{' '}
                  {result.tuning.iterations} passes · {Math.round(result.tuning.finalScale * 96)} dpi
                </>
              )}
            </div>
          </div>
        )}

        {/* actions */}
        <div className="flex items-center justify-between border-t border-ink-700 pt-4">
          <span className="text-xs text-ink-400">
            {busy ? progress : `Ready to download ${finalFileName}`}
          </span>
          <div className="flex gap-2">
            <button className="btn" onClick={onClose}>
              Close
            </button>
            <button className="btn btn-primary" onClick={run} disabled={busy || pages.length === 0}>
              {busy ? (
                <span className="flex items-center gap-2">
                  <Spinner /> Exporting…
                </span>
              ) : (
                <>
                  <IconDownload width={16} height={16} /> Export &amp; Download
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

function Modal({ children, onClose, title }: { children: React.ReactNode; onClose: () => void; title: string }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div
        className="animate-pop max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-ink-700 bg-ink-850 p-6 shadow-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button className="tool-btn h-8 w-8" onClick={onClose}>
            <IconX />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="label mb-2">{label}</div>
      {children}
    </div>
  )
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-ink-850 px-2 py-2">
      <div className="text-sm font-semibold tabular-nums text-ink-100">{value}</div>
      <div className="text-[10px] uppercase tracking-wide text-ink-500">{label}</div>
    </div>
  )
}

function RangeRow({
  label,
  min,
  max,
  step,
  value,
  display,
  onChange,
}: {
  label: string
  min: number
  max: number
  step: number
  value: number
  display: string
  onChange: (v: number) => void
}) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="text-ink-300">{label}</span>
        <span className="tabular-nums text-ink-200">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full"
      />
    </div>
  )
}

function CheckChip({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string
  hint: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
        checked ? 'border-forge bg-forge/10' : 'border-ink-700 bg-ink-800 hover:border-ink-500'
      }`}
    >
      <span
        className={`flex h-4 w-4 items-center justify-center rounded border ${
          checked ? 'border-forge bg-forge text-ink-950' : 'border-ink-500'
        }`}
      >
        {checked && <span className="text-[10px] font-bold">✓</span>}
      </span>
      <span>
        <span className={`block text-xs font-medium ${checked ? 'text-forge' : 'text-ink-200'}`}>{label}</span>
        <span className="block text-[10px] text-ink-500">{hint}</span>
      </span>
    </button>
  )
}

function Spinner() {
  return <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-ink-950/40 border-t-ink-950" />
}
