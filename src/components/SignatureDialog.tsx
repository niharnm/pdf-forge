import { useEffect, useRef, useState } from 'react'
import { IconUpload, IconX } from './icons'

type Mode = 'draw' | 'type' | 'upload'

export default function SignatureDialog({
  onCancel,
  onInsert,
}: {
  onCancel: () => void
  onInsert: (src: string, aspectRatio: number) => void | Promise<void>
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawingRef = useRef(false)
  const lastRef = useRef<{ x: number; y: number } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [mode, setMode] = useState<Mode>('draw')
  const [typedName, setTypedName] = useState('')
  const [uploaded, setUploaded] = useState<{ src: string; aspectRatio: number } | null>(null)
  const [hasInk, setHasInk] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.width = 900
    canvas.height = 300
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.lineWidth = 5
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#111111'
  }, [])

  const pointFor = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    }
  }

  const clearDrawing = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height)
    setHasInk(false)
    lastRef.current = null
  }

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'draw') return
    e.currentTarget.setPointerCapture(e.pointerId)
    drawingRef.current = true
    lastRef.current = pointFor(e)
    setHasInk(true)
  }

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || mode !== 'draw') return
    const next = pointFor(e)
    const last = lastRef.current ?? next
    const ctx = canvasRef.current!.getContext('2d')!
    ctx.beginPath()
    ctx.moveTo(last.x, last.y)
    ctx.lineTo(next.x, next.y)
    ctx.stroke()
    lastRef.current = next
  }

  const endDraw = () => {
    drawingRef.current = false
    lastRef.current = null
  }

  const onFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const src = await new Promise<string>((res) => {
      const reader = new FileReader()
      reader.onload = () => res(reader.result as string)
      reader.readAsDataURL(file)
    })
    const img = await loadImage(src)
    setUploaded({ src, aspectRatio: img.naturalWidth / Math.max(1, img.naturalHeight) })
    setMode('upload')
  }

  const insert = async () => {
    if (mode === 'draw') {
      if (!hasInk || !canvasRef.current) return
      await onInsert(canvasRef.current.toDataURL('image/png'), 3)
      return
    }
    if (mode === 'type') {
      const name = typedName.trim()
      if (!name) return
      const sig = typedSignature(name)
      await onInsert(sig.src, sig.aspectRatio)
      return
    }
    if (uploaded) await onInsert(uploaded.src, uploaded.aspectRatio)
  }

  const canInsert =
    (mode === 'draw' && hasInk) || (mode === 'type' && typedName.trim().length > 0) || (mode === 'upload' && uploaded)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onCancel}>
      <div
        className="animate-pop w-full max-w-xl rounded-xl border border-ink-700 bg-ink-850 p-5 shadow-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Create signature</h2>
            <p className="mt-0.5 text-xs text-ink-400">Draw, type, or upload a signature, then place it on the PDF.</p>
          </div>
          <button className="tool-btn h-8 w-8" onClick={onCancel} title="Close">
            <IconX />
          </button>
        </div>

        <div className="seg mb-4">
          {(['draw', 'type', 'upload'] as Mode[]).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`seg-item ${mode === m ? 'seg-item-active' : ''}`}
            >
              {m === 'draw' ? 'Draw' : m === 'type' ? 'Type' : 'Upload'}
            </button>
          ))}
        </div>

        {mode === 'draw' && (
          <div>
            <canvas
              ref={canvasRef}
              className="h-40 w-full touch-none rounded-lg border border-ink-600 bg-white"
              onPointerDown={startDraw}
              onPointerMove={moveDraw}
              onPointerUp={endDraw}
              onPointerCancel={endDraw}
            />
            <div className="mt-2 flex justify-end">
              <button className="btn btn-ghost" onClick={clearDrawing}>
                Clear
              </button>
            </div>
          </div>
        )}

        {mode === 'type' && (
          <div className="rounded-lg border border-ink-700 bg-ink-800/60 p-3">
            <input
              className="input w-full"
              value={typedName}
              onChange={(e) => setTypedName(e.target.value)}
              placeholder="Type your name"
              autoFocus
            />
            <div className="mt-4 rounded-md bg-white px-4 py-5 text-center text-4xl text-black [font-family:'Snell_Roundhand','Brush_Script_MT',cursive]">
              {typedName || 'Your signature'}
            </div>
          </div>
        )}

        {mode === 'upload' && (
          <div className="rounded-lg border border-ink-700 bg-ink-800/60 p-4">
            {uploaded ? (
              <div className="flex items-center gap-4">
                <div className="flex h-24 flex-1 items-center justify-center rounded-md bg-white p-3">
                  <img src={uploaded.src} className="max-h-full max-w-full object-contain" alt="Signature preview" />
                </div>
                <button className="btn btn-ghost" onClick={() => fileRef.current?.click()}>
                  Replace
                </button>
              </div>
            ) : (
              <button className="btn btn-ghost w-full border border-dashed border-ink-600 py-8" onClick={() => fileRef.current?.click()}>
                <IconUpload width={16} height={16} /> Upload signature image
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFilePicked} />
          </div>
        )}

        <div className="mt-5 flex items-center justify-between border-t border-ink-700 pt-4">
          <span className="text-[11px] text-ink-500">Use this for documents you are authorized to sign.</span>
          <div className="flex gap-2">
            <button className="btn" onClick={onCancel}>
              Cancel
            </button>
            <button className="btn btn-primary" disabled={!canInsert} onClick={insert}>
              Add signature
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function typedSignature(name: string): { src: string; aspectRatio: number } {
  const canvas = document.createElement('canvas')
  canvas.width = 900
  canvas.height = 300
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#111111'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = "112px 'Snell Roundhand', 'Brush Script MT', cursive"
  ctx.fillText(name, canvas.width / 2, canvas.height / 2)
  return { src: canvas.toDataURL('image/png'), aspectRatio: 3 }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}
