import { useRef, useState } from 'react'
import { useEditor } from '../store/editorStore'
import { IconCopy, IconPlus, IconRotate, IconTrash } from './icons'

export default function Sidebar() {
  const pages = useEditor((s) => s.pages)
  const current = useEditor((s) => s.current)
  const objects = useEditor((s) => s.objects)
  const setCurrent = useEditor((s) => s.setCurrent)
  const addBlankPage = useEditor((s) => s.addBlankPage)
  const deletePage = useEditor((s) => s.deletePage)
  const duplicatePage = useEditor((s) => s.duplicatePage)
  const rotatePage = useEditor((s) => s.rotatePage)
  const movePage = useEditor((s) => s.movePage)

  const dragIndex = useRef<number | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)

  return (
    <div className="flex w-44 flex-col border-r border-ink-700 bg-ink-850">
      <div className="flex items-center justify-between px-3 py-2.5">
        <span className="text-xs font-semibold uppercase tracking-wider text-ink-300">
          Pages {pages.length > 0 && <span className="text-ink-500">· {pages.length}</span>}
        </span>
        <button
          className="tool-btn h-7 w-7"
          title="Add blank page"
          onClick={() => addBlankPage()}
          disabled={pages.length === 0}
        >
          <IconPlus width={16} height={16} />
        </button>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto px-3 pb-4">
        {pages.map((p, i) => {
          const count = objects.filter((o) => o.page === i).length
          const ar = (p.rotation === 90 || p.rotation === 270 ? p.height / p.width : p.width / p.height)
          return (
            <div
              key={p.id}
              draggable
              onDragStart={() => (dragIndex.current = i)}
              onDragOver={(e) => {
                e.preventDefault()
                setOverIndex(i)
              }}
              onDrop={() => {
                if (dragIndex.current !== null && dragIndex.current !== i) movePage(dragIndex.current, i)
                dragIndex.current = null
                setOverIndex(null)
              }}
              onDragEnd={() => {
                dragIndex.current = null
                setOverIndex(null)
              }}
              onClick={() => setCurrent(i)}
              className={`group relative cursor-pointer rounded-lg border p-1.5 transition-colors ${
                i === current
                  ? 'border-forge bg-forge/10'
                  : overIndex === i
                    ? 'border-forge/50 bg-ink-800'
                    : 'border-ink-700 bg-ink-800 hover:border-ink-500'
              }`}
            >
              <div
                className="relative mx-auto overflow-hidden rounded bg-white shadow"
                style={{ aspectRatio: String(ar || 0.77), maxHeight: 150 }}
              >
                {p.bg ? (
                  <img
                    src={p.bg}
                    alt={`page ${i + 1}`}
                    className="h-full w-full object-contain"
                    style={{ transform: `rotate(${p.rotation}deg)` }}
                    draggable={false}
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[10px] text-ink-400">
                    blank
                  </div>
                )}
                {count > 0 && (
                  <span className="absolute right-1 top-1 rounded bg-forge px-1 text-[9px] font-bold text-ink-950">
                    {count}
                  </span>
                )}
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span className={`text-[11px] ${i === current ? 'text-forge' : 'text-ink-400'}`}>
                  {i + 1}
                </span>
                <div className="flex gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                  <MiniBtn title="Rotate 90°" onClick={(e) => stop(e, () => rotatePage(i, 90))}>
                    <IconRotate width={13} height={13} />
                  </MiniBtn>
                  <MiniBtn title="Duplicate" onClick={(e) => stop(e, () => duplicatePage(i))}>
                    <IconCopy width={13} height={13} />
                  </MiniBtn>
                  <MiniBtn title="Delete" onClick={(e) => stop(e, () => deletePage(i))} danger>
                    <IconTrash width={13} height={13} />
                  </MiniBtn>
                </div>
              </div>
            </div>
          )
        })}
        {pages.length === 0 && (
          <p className="px-1 py-6 text-center text-[11px] text-ink-500">No pages yet</p>
        )}
      </div>
    </div>
  )
}

function MiniBtn({
  children,
  onClick,
  title,
  danger,
}: {
  children: React.ReactNode
  onClick: (e: React.MouseEvent) => void
  title: string
  danger?: boolean
}) {
  return (
    <button
      title={title}
      onClick={onClick}
      className={`flex h-5 w-5 items-center justify-center rounded text-ink-300 hover:bg-ink-600 ${
        danger ? 'hover:text-red-400' : 'hover:text-ink-100'
      }`}
    >
      {children}
    </button>
  )
}

function stop(e: React.MouseEvent, fn: () => void) {
  e.stopPropagation()
  fn()
}
