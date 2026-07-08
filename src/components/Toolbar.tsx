import { useEditor } from '../store/editorStore'
import type { Tool } from '../types'
import {
  IconArrow,
  IconCircle,
  IconCleanup,
  IconEraser,
  IconHand,
  IconHighlighter,
  IconImage,
  IconLine,
  IconPen,
  IconSelect,
  IconSignature,
  IconSquare,
  IconText,
} from './icons'

interface ToolDef {
  id: Tool
  label: string
  key: string
  Icon: (p: any) => JSX.Element
}

const TOOLS: ToolDef[] = [
  { id: 'select', label: 'Select / Move', key: 'V', Icon: IconSelect },
  { id: 'pan', label: 'Pan (Space)', key: 'H', Icon: IconHand },
  { id: 'pen', label: 'Pen', key: 'P', Icon: IconPen },
  { id: 'highlighter', label: 'Highlighter', key: 'M', Icon: IconHighlighter },
  { id: 'rect', label: 'Rectangle', key: 'R', Icon: IconSquare },
  { id: 'ellipse', label: 'Ellipse', key: 'O', Icon: IconCircle },
  { id: 'line', label: 'Line', key: 'L', Icon: IconLine },
  { id: 'arrow', label: 'Arrow', key: 'A', Icon: IconArrow },
  { id: 'text', label: 'Text', key: 'T', Icon: IconText },
  { id: 'signature', label: 'Signature', key: 'S', Icon: IconSignature },
  { id: 'image', label: 'Place image', key: 'I', Icon: IconImage },
  { id: 'cleanup', label: 'Clean up PDF content', key: 'W', Icon: IconCleanup },
  { id: 'eraser', label: 'Erase annotations', key: 'E', Icon: IconEraser },
]

export default function Toolbar() {
  const tool = useEditor((s) => s.tool)
  const setTool = useEditor((s) => s.setTool)
  const hasDoc = useEditor((s) => s.pages.length > 0)

  return (
    <div className="flex w-14 flex-col items-center gap-1 border-r border-ink-700 bg-ink-850 py-3">
      {TOOLS.map((t) => (
        <button
          key={t.id}
          disabled={!hasDoc}
          onClick={() => setTool(t.id)}
          title={`${t.label} (${t.key})`}
          className={`tool-btn group relative ${tool === t.id ? 'tool-btn-active' : ''} ${
            !hasDoc ? 'opacity-30' : ''
          }`}
        >
          <t.Icon />
          <span className="pointer-events-none absolute left-12 z-30 hidden whitespace-nowrap rounded-md bg-ink-700 px-2 py-1 text-xs text-ink-100 shadow-panel group-hover:block">
            {t.label} <span className="ml-1 text-ink-400">{t.key}</span>
          </span>
        </button>
      ))}
    </div>
  )
}
