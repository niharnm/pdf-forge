import { useEditor } from '../store/editorStore'
import type { EditorObject } from '../types'
import { nanoid } from 'nanoid'
import {
  IconBringFront,
  IconCopy,
  IconSpark,
  IconSendBack,
  IconTrash,
} from './icons'

const SWATCHES = [
  '#ff4747',
  '#ff6b3d',
  '#ffb000',
  '#ffe14d',
  '#37d67a',
  '#1f9d55',
  '#2d9cdb',
  '#1f6feb',
  '#7b5cff',
  '#d63aff',
  '#000000',
  '#5a5a6b',
  '#b8b8c6',
  '#ffffff',
]

export default function PropertiesPanel() {
  const tool = useEditor((s) => s.tool)
  const style = useEditor((s) => s.style)
  const setStyle = useEditor((s) => s.setStyle)
  const selectedIds = useEditor((s) => s.selectedIds)
  const objects = useEditor((s) => s.objects)
  const removeObjects = useEditor((s) => s.removeObjects)
  const duplicateSelection = useEditor((s) => s.duplicateSelection)
  const bringForward = useEditor((s) => s.bringForward)
  const sendBackward = useEditor((s) => s.sendBackward)
  const addObject = useEditor((s) => s.addObject)
  const pages = useEditor((s) => s.pages)
  const current = useEditor((s) => s.current)
  const setTool = useEditor((s) => s.setTool)
  const setStatus = useEditor((s) => s.setStatus)

  const selected = objects.filter((o) => selectedIds.includes(o.id))
  const sole = selected.length === 1 ? selected[0] : null
  const page = pages[current]

  const isHi = tool === 'highlighter'
  const isText = tool === 'text' || sole?.type === 'text'
  const isSignature = tool === 'signature' || sole?.type === 'signature'
  const isCleanup = tool === 'cleanup' || sole?.type === 'cleanup'
  const isShape =
    ['rect', 'ellipse'].includes(tool) || (sole && ['rect', 'ellipse'].includes(sole.type))

  const colorValue = isHi
    ? style.highlightColor
    : isText
      ? style.textColor
      : isCleanup
        ? sole?.type === 'cleanup'
          ? sole.fill
          : style.fill ?? '#ffffff'
        : style.stroke
  const setColor = (c: string) =>
    setStyle(
      isHi
        ? { highlightColor: c }
        : isText
          ? { textColor: c, stroke: c }
          : isCleanup
            ? { fill: c }
            : { stroke: c },
    )

  const addCleanupPreset = (kind: 'center' | 'diagonal' | 'page') => {
    if (!page) return
    const common = {
      id: nanoid(10),
      page: current,
      type: 'cleanup' as const,
      fill: '#ffffff',
      opacity: 1,
      rotation: kind === 'diagonal' ? -24 : 0,
    }
    const obj =
      kind === 'center'
        ? {
            ...common,
            x: page.width * 0.18,
            y: page.height * 0.38,
            w: page.width * 0.64,
            h: page.height * 0.18,
          }
        : kind === 'diagonal'
          ? {
              ...common,
              x: page.width * 0.04,
              y: page.height * 0.43,
              w: page.width * 0.92,
              h: page.height * 0.14,
            }
          : {
              ...common,
              x: page.width * 0.08,
              y: page.height * 0.08,
              w: page.width * 0.84,
              h: page.height * 0.84,
            }
    addObject(obj)
    setTool('select')
    setStatus('Added cleanup patch. Resize it to cover only the area you want removed.')
  }

  return (
    <div className="flex w-64 flex-col gap-4 overflow-y-auto border-l border-ink-700 bg-ink-850 p-4 text-sm">
      <Section title={sole ? labelFor(sole) : isHi ? 'Highlighter' : isCleanup ? 'Cleanup' : isSignature ? 'Signature' : 'Style'}>
        <div className="space-y-3">
          {!isSignature && (
          <div>
            <div className="label mb-1.5">{isCleanup ? 'Cover color' : 'Color'}</div>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={normalizeHex(colorValue)}
                onChange={(e) => setColor(e.target.value)}
                className="h-8 w-10"
              />
              <input
                className="input w-full"
                value={colorValue}
                onChange={(e) => setColor(e.target.value)}
              />
            </div>
            <div className="mt-2 grid grid-cols-7 gap-1.5">
              {SWATCHES.map((c) => (
                <button
                  key={c}
                  title={c}
                  onClick={() => setColor(c)}
                  className="h-5 w-5 rounded-md border border-ink-600 transition-transform hover:scale-110"
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>
          )}

          {isSignature && (
            <div className="rounded-lg border border-ink-700 bg-ink-800/60 p-3 text-xs leading-relaxed text-ink-400">
              Click the PDF to create a drawn, typed, or uploaded signature. Select it afterward to resize and align it.
            </div>
          )}

          {isShape && (
            <div>
              <div className="label mb-1.5">Fill</div>
              <div className="flex items-center gap-2">
                <button
                  className={`seg-item ${style.fill === null ? 'seg-item-active' : ''}`}
                  onClick={() => setStyle({ fill: null })}
                >
                  None
                </button>
                <input
                  type="color"
                  value={normalizeHex(style.fill ?? '#000000')}
                  onChange={(e) => setStyle({ fill: e.target.value })}
                  className="h-8 w-10"
                />
              </div>
            </div>
          )}

          {!isText && !isCleanup && (
            <Slider
              label={`Stroke width`}
              min={1}
              max={isHi ? 60 : 40}
              step={1}
              value={isHi ? style.highlightWidth : style.width}
              suffix="px"
              onChange={(v) => setStyle(isHi ? { highlightWidth: v } : { width: v })}
            />
          )}

          {isText && (
            <>
              <Slider
                label="Font size"
                min={6}
                max={120}
                step={1}
                value={sole?.type === 'text' ? sole.fontSize : style.fontSize}
                suffix="pt"
                onChange={(v) => setStyle({ fontSize: v })}
              />
              <div className="flex gap-2">
                <Toggle
                  label="Bold"
                  active={sole?.type === 'text' ? sole.bold : style.bold}
                  onClick={() => setStyle({ bold: !(sole?.type === 'text' ? sole.bold : style.bold) })}
                />
                <Toggle
                  label="Italic"
                  active={sole?.type === 'text' ? sole.italic : style.italic}
                  onClick={() => setStyle({ italic: !(sole?.type === 'text' ? sole.italic : style.italic) })}
                />
              </div>
              {sole?.type === 'text' && (
                <div>
                  <div className="label mb-1.5">Align</div>
                  <div className="seg">
                    {(['left', 'center', 'right'] as const).map((align) => (
                      <button
                        key={align}
                        className={`seg-item ${sole.align === align ? 'seg-item-active' : ''}`}
                        onClick={() => {
                          const st = useEditor.getState()
                          const before = st.snapshot()
                          st.updateObject(sole.id, { align } as any)
                          st.commit(before)
                        }}
                      >
                        {align}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          <Slider
            label="Opacity"
            min={0.1}
            max={1}
            step={0.05}
            value={style.opacity}
            suffix=""
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => setStyle({ opacity: v })}
          />
        </div>
      </Section>

      {isCleanup && (
        <Section title="Watermark cleanup">
          <div className="grid gap-2">
            <PresetButton label="Centered stamp" onClick={() => addCleanupPreset('center')} />
            <PresetButton label="Diagonal band" onClick={() => addCleanupPreset('diagonal')} />
            <PresetButton label="Large area" onClick={() => addCleanupPreset('page')} />
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-ink-400">
            Use cleanup patches only on documents you own or have permission to edit.
          </p>
        </Section>
      )}

      {selected.length > 0 && (
        <Section title={`Selection · ${selected.length}`}>
          <div className="grid grid-cols-4 gap-1.5">
            <ActionBtn title="Duplicate" onClick={duplicateSelection}>
              <IconCopy />
            </ActionBtn>
            <ActionBtn title="Bring forward" onClick={() => sole && bringForward(sole.id)} disabled={!sole}>
              <IconBringFront />
            </ActionBtn>
            <ActionBtn title="Send backward" onClick={() => sole && sendBackward(sole.id)} disabled={!sole}>
              <IconSendBack />
            </ActionBtn>
            <ActionBtn title="Delete" danger onClick={() => removeObjects(selectedIds)}>
              <IconTrash />
            </ActionBtn>
          </div>
          {sole && (
            <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-ink-400">
              <Info k="Type" v={labelFor(sole)} />
              <Info k="Rotation" v={`${Math.round(sole.rotation)}°`} />
            </div>
          )}
        </Section>
      )}

      <div className="mt-auto rounded-lg border border-ink-700 bg-ink-800/60 p-3 text-[11px] leading-relaxed text-ink-400">
        <p className="mb-1 font-semibold text-ink-300">Tips</p>
        <p>Hold <Kbd>Shift</Kbd> while drawing for squares, circles & straight lines.</p>
        <p className="mt-1">Hold <Kbd>Ctrl</Kbd> + scroll to zoom · <Kbd>Space</Kbd> drag to pan.</p>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-300">{title}</h3>
      {children}
    </div>
  )
}

function Slider({
  label,
  min,
  max,
  step,
  value,
  onChange,
  suffix,
  format,
}: {
  label: string
  min: number
  max: number
  step: number
  value: number
  onChange: (v: number) => void
  suffix?: string
  format?: (v: number) => string
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="label">{label}</span>
        <span className="text-xs tabular-nums text-ink-300">
          {format ? format(value) : `${value}${suffix ?? ''}`}
        </span>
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

function Toggle({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`seg-item flex-1 border border-ink-700 ${active ? 'seg-item-active' : ''}`}>
      {label}
    </button>
  )
}

function ActionBtn({
  children,
  onClick,
  title,
  danger,
  disabled,
}: {
  children: React.ReactNode
  onClick: () => void
  title: string
  danger?: boolean
  disabled?: boolean
}) {
  return (
    <button
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={`flex h-9 items-center justify-center rounded-md border border-ink-700 bg-ink-800 transition-colors disabled:opacity-30 ${
        danger ? 'hover:border-red-500/50 hover:text-red-400' : 'hover:bg-ink-700'
      }`}
    >
      {children}
    </button>
  )
}

function Info({ k, v }: { k: string; v: string }) {
  return (
    <>
      <span>{k}</span>
      <span className="text-right text-ink-200">{v}</span>
    </>
  )
}

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-ink-600 bg-ink-700 px-1 text-[10px] text-ink-200">{children}</kbd>
}

function PresetButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center justify-between rounded-md border border-ink-700 bg-ink-800 px-3 py-2 text-left text-xs text-ink-200 transition-colors hover:border-forge/50 hover:text-ink-100"
    >
      <span>{label}</span>
      <IconSpark width={14} height={14} className="text-forge" />
    </button>
  )
}

function labelFor(o: EditorObject): string {
  return { path: 'Pen stroke', highlight: 'Highlight', rect: 'Rectangle', ellipse: 'Ellipse', line: 'Line', arrow: 'Arrow', text: 'Text', image: 'Image', signature: 'Signature', cleanup: 'Cleanup patch' }[o.type]
}

function normalizeHex(c: string): string {
  if (/^#[0-9a-fA-F]{6}$/.test(c)) return c
  if (/^#[0-9a-fA-F]{3}$/.test(c)) return '#' + c.slice(1).split('').map((x) => x + x).join('')
  return '#000000'
}
