import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { nanoid } from 'nanoid'
import { useEditor } from '../store/editorStore'
import type { EditorObject, Point, TextObject } from '../types'
import {
  boundsCenter,
  hitTest,
  objectBounds,
  unionBounds,
  type Bounds,
} from '../lib/geometry'
import { drawObject } from '../lib/renderObjects'
import { getImage, preloadImage } from '../lib/imageCache'
import { resizeObject, translateObject } from '../lib/transform'
import { loadImage } from '../lib/importers'
import SignatureDialog from './SignatureDialog'

const HANDLE = 8
const ROTATE_OFFSET = 26

type HandleId = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'rot'

type Drag =
  | { kind: 'none' }
  | { kind: 'draw'; tool: string }
  | { kind: 'move'; last: Point }
  | { kind: 'resize'; handle: HandleId; oldBounds: Bounds; originals: EditorObject[] }
  | { kind: 'rotate'; center: Point; startAngle: number; startRotation: number; id: string }
  | { kind: 'pan'; startClient: Point; startPan: Point }
  | { kind: 'marquee'; start: Point; current: Point; additive: boolean }

export default function Canvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const store = useEditor
  const pages = useEditor((s) => s.pages)
  const current = useEditor((s) => s.current)
  const tool = useEditor((s) => s.tool)
  const zoom = useEditor((s) => s.zoom)

  const [pan, setPan] = useState<Point>({ x: 60, y: 40 })
  const [spaceDown, setSpaceDown] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [signaturePoint, setSignaturePoint] = useState<Point | null>(null)
  const editBeforeRef = useRef<any>(null)
  const editingObj = useEditor(
    useCallback((s) => {
      if (!editingId) return null
      return s.objects.find((o): o is TextObject => o.id === editingId && o.type === 'text') ?? null
    }, [editingId]),
  )

  const dragRef = useRef<Drag>({ kind: 'none' })
  const draftRef = useRef<EditorObject | null>(null)
  const rafRef = useRef<number | null>(null)
  const dprRef = useRef(Math.max(1, window.devicePixelRatio || 1))
  const fittedRef = useRef<string>('')
  const imagePointRef = useRef<Point | null>(null)

  const page = pages[current]

  // ── View transform helpers ──────────────────────────────────────────────────
  const view = useMemo(() => {
    const ds = zoom
    if (!page) return null
    const rotated = page.rotation === 90 || page.rotation === 270
    const W = rotated ? page.height : page.width
    const H = rotated ? page.width : page.height
    const rad = (page.rotation * Math.PI) / 180
    const cos = Math.cos(rad)
    const sin = Math.sin(rad)
    const w = page.width
    const h = page.height
    const toCanvas = (p: Point): Point => {
      const dx = p.x - w / 2
      const dy = p.y - h / 2
      const bx = W / 2 + (dx * cos - dy * sin)
      const by = H / 2 + (dx * sin + dy * cos)
      return { x: pan.x + bx * ds, y: pan.y + by * ds }
    }
    const toPage = (c: Point): Point => {
      const bx = (c.x - pan.x) / ds
      const by = (c.y - pan.y) / ds
      const dx = bx - W / 2
      const dy = by - H / 2
      // inverse rotation (−r)
      const x = w / 2 + (dx * cos + dy * sin)
      const y = h / 2 + (-dx * sin + dy * cos)
      return { x, y }
    }
    return { ds, W, H, w, h, toCanvas, toPage, boxW: W * ds, boxH: H * ds }
  }, [page, zoom, pan])

  const objectsOnPage = useCallback(
    () => store.getState().objects.filter((o) => o.page === current),
    [store, current],
  )

  // ── Drawing ───────────────────────────────────────────────────────────────
  const draw = useCallback(() => {
    rafRef.current = null
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container || !view || !page) return
    const dpr = dprRef.current
    const cw = container.clientWidth
    const ch = container.clientHeight
    if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
      canvas.width = Math.floor(cw * dpr)
      canvas.height = Math.floor(ch * dpr)
      canvas.style.width = cw + 'px'
      canvas.style.height = ch + 'px'
    }
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, cw, ch)

    const { ds, w, h, boxW, boxH } = view
    const sel = store.getState().selectedIds

    // page drop shadow + sheet
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.5)'
    ctx.shadowBlur = 24
    ctx.shadowOffsetY = 8
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(pan.x, pan.y, boxW, boxH)
    ctx.restore()

    // page content (rotated)
    ctx.save()
    ctx.beginPath()
    ctx.rect(pan.x, pan.y, boxW, boxH)
    ctx.clip()
    ctx.translate(pan.x, pan.y)
    ctx.translate(boxW / 2, boxH / 2)
    ctx.rotate((page.rotation * Math.PI) / 180)
    ctx.translate((-w * ds) / 2, (-h * ds) / 2)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w * ds, h * ds)
    if (page.bg) {
      const img = getImage(page.bg)
      if (img) ctx.drawImage(img, 0, 0, w * ds, h * ds)
    }
    for (const o of objectsOnPage()) {
      if (o.id === editingId) continue
      drawObject(ctx, o, ds)
    }
    if (draftRef.current) drawObject(ctx, draftRef.current, ds)
    ctx.restore()

    // page border
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'
    ctx.lineWidth = 1
    ctx.strokeRect(pan.x + 0.5, pan.y + 0.5, boxW, boxH)

    // selection overlay
    const drag = dragRef.current
    const selected = objectsOnPage().filter((o) => sel.includes(o.id) && o.id !== editingId)
    if (selected.length && drag.kind !== 'draw' && drag.kind !== 'marquee') {
      drawSelection(ctx, selected, view)
    }
    if (drag.kind === 'marquee') {
      const a = view.toCanvas(drag.start)
      const b = view.toCanvas(drag.current)
      ctx.save()
      ctx.fillStyle = 'rgba(255,107,61,0.12)'
      ctx.strokeStyle = '#ff6b3d'
      ctx.lineWidth = 1
      ctx.setLineDash([4, 3])
      ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y))
      ctx.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y))
      ctx.restore()
    }
  }, [view, page, editingId, objectsOnPage, pan, store])

  const scheduleDraw = useCallback(() => {
    if (rafRef.current == null) rafRef.current = requestAnimationFrame(draw)
  }, [draw])

  // redraw on store changes
  useEffect(() => {
    const unsub = store.subscribe(() => scheduleDraw())
    scheduleDraw()
    return () => unsub()
  }, [store, scheduleDraw])
  useEffect(() => scheduleDraw(), [scheduleDraw, pan, zoom, current, pages, editingId])

  // preload current + neighbour backgrounds
  useEffect(() => {
    const around = [current - 1, current, current + 1]
    for (const i of around) {
      const p = pages[i]
      if (p?.bg) preloadImage(p.bg).then(() => scheduleDraw()).catch(() => {})
    }
  }, [current, pages, scheduleDraw])

  // resize observer
  useEffect(() => {
    const c = containerRef.current
    if (!c) return
    const ro = new ResizeObserver(() => scheduleDraw())
    ro.observe(c)
    return () => ro.disconnect()
  }, [scheduleDraw])

  // fit to window on first load of a page set / size change
  useEffect(() => {
    if (!page || !containerRef.current) return
    const key = `${page.id}:${page.rotation}`
    if (fittedRef.current === key) return
    fittedRef.current = key
    fitToWindow()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page?.id, page?.rotation])

  const fitToWindow = useCallback(() => {
    const c = containerRef.current
    if (!c || !page) return
    const rotated = page.rotation === 90 || page.rotation === 270
    const W = rotated ? page.height : page.width
    const H = rotated ? page.width : page.height
    const margin = 64
    const z = Math.min((c.clientWidth - margin) / W, (c.clientHeight - margin) / H, 4)
    const ds = Math.max(0.1, z)
    store.getState().setZoom(ds)
    setPan({ x: (c.clientWidth - W * ds) / 2, y: (c.clientHeight - H * ds) / 2 })
  }, [page, store])

  useEffect(() => {
    ;(window as any).__pdfForgeFit = fitToWindow
  }, [fitToWindow])

  // ── Pointer interaction ─────────────────────────────────────────────────────
  const getPagePoint = (e: React.PointerEvent | PointerEvent): Point => {
    const rect = canvasRef.current!.getBoundingClientRect()
    return view!.toPage({ x: e.clientX - rect.left, y: e.clientY - rect.top })
  }
  const getClientPoint = (e: React.PointerEvent): Point => ({ x: e.clientX, y: e.clientY })

  const handlesFor = (b: Bounds): Record<HandleId, Point> => ({
    nw: { x: b.x, y: b.y },
    n: { x: b.x + b.w / 2, y: b.y },
    ne: { x: b.x + b.w, y: b.y },
    e: { x: b.x + b.w, y: b.y + b.h / 2 },
    se: { x: b.x + b.w, y: b.y + b.h },
    s: { x: b.x + b.w / 2, y: b.y + b.h },
    sw: { x: b.x, y: b.y + b.h },
    w: { x: b.x, y: b.y + b.h / 2 },
    rot: { x: b.x + b.w / 2, y: b.y },
  })

  const hitHandle = (canvasPt: Point): HandleId | null => {
    const st = store.getState()
    const selected = objectsOnPage().filter((o) => st.selectedIds.includes(o.id))
    if (!selected.length || !view) return null
    const b = unionBounds(selected.map(objectBounds))
    const handles = handlesFor(b)
    // rotate handle sits above the top-center in screen space
    const topCenter = view.toCanvas({ x: b.x + b.w / 2, y: b.y })
    const rotPt = { x: topCenter.x, y: topCenter.y - ROTATE_OFFSET }
    if (selected.length === 1 && dist(canvasPt, rotPt) <= HANDLE) return 'rot'
    for (const id of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as HandleId[]) {
      const cp = view.toCanvas(handles[id])
      if (dist(canvasPt, cp) <= HANDLE) return id
    }
    return null
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (!view || !page) return
    if (editingId) commitTextEdit()
    canvasRef.current!.setPointerCapture(e.pointerId)
    const p = getPagePoint(e)
    const st = store.getState()
    const isPan = tool === 'pan' || spaceDown || e.button === 1

    if (isPan) {
      dragRef.current = { kind: 'pan', startClient: getClientPoint(e), startPan: { ...pan } }
      return
    }

    const canvasPt = { x: e.clientX - canvasRef.current!.getBoundingClientRect().left, y: e.clientY - canvasRef.current!.getBoundingClientRect().top }

    switch (tool) {
      case 'select': {
        const handle = hitHandle(canvasPt)
        if (handle) {
          const selected = objectsOnPage().filter((o) => st.selectedIds.includes(o.id))
          editBeforeRef.current = st.snapshot()
          if (handle === 'rot' && selected.length === 1) {
            const b = objectBounds(selected[0])
            const c = boundsCenter(b)
            dragRef.current = {
              kind: 'rotate',
              center: c,
              startAngle: Math.atan2(p.y - c.y, p.x - c.x),
              startRotation: selected[0].rotation,
              id: selected[0].id,
            }
          } else {
            dragRef.current = {
              kind: 'resize',
              handle,
              oldBounds: unionBounds(selected.map(objectBounds)),
              originals: selected.map((o) => structuredClone(o)),
            }
          }
          return
        }
        // hit object?
        const objs = objectsOnPage()
        let hit: EditorObject | null = null
        for (let i = objs.length - 1; i >= 0; i--) {
          if (hitTest(objs[i], p, 6 / view.ds)) {
            hit = objs[i]
            break
          }
        }
        if (hit) {
          if (e.shiftKey) st.toggleSelect(hit.id)
          else if (!st.selectedIds.includes(hit.id)) st.selectOne(hit.id)
          editBeforeRef.current = st.snapshot()
          dragRef.current = { kind: 'move', last: p }
        } else {
          if (!e.shiftKey) st.clearSelection()
          dragRef.current = { kind: 'marquee', start: p, current: p, additive: e.shiftKey }
        }
        break
      }
      case 'pen':
      case 'highlighter': {
        const s = st.style
        draftRef.current = {
          id: nanoid(10),
          page: current,
          type: tool === 'pen' ? 'path' : 'highlight',
          points: [p],
          stroke: tool === 'pen' ? s.stroke : s.highlightColor,
          width: tool === 'pen' ? s.width : s.highlightWidth,
          opacity: tool === 'pen' ? s.opacity : 0.4,
          rotation: 0,
        }
        dragRef.current = { kind: 'draw', tool }
        break
      }
      case 'rect':
      case 'ellipse':
      case 'cleanup': {
        const s = st.style
        draftRef.current = {
          id: nanoid(10),
          page: current,
          type: tool,
          x: p.x,
          y: p.y,
          w: 0,
          h: 0,
          ...(tool === 'cleanup'
            ? { fill: '#ffffff', opacity: 1 }
            : { stroke: s.stroke, fill: s.fill, width: s.width, opacity: s.opacity }),
          rotation: 0,
        } as EditorObject
        dragRef.current = { kind: 'draw', tool }
        break
      }
      case 'line':
      case 'arrow': {
        const s = st.style
        draftRef.current = {
          id: nanoid(10),
          page: current,
          type: tool,
          x1: p.x,
          y1: p.y,
          x2: p.x,
          y2: p.y,
          stroke: s.stroke,
          width: s.width,
          opacity: s.opacity,
          rotation: 0,
        }
        dragRef.current = { kind: 'draw', tool }
        break
      }
      case 'text': {
        const s = st.style
        const lineHeight = 1.25
        const h = s.fontSize * lineHeight
        const obj: EditorObject = {
          id: nanoid(10),
          page: current,
          type: 'text',
          x: p.x,
          y: Math.max(0, p.y - s.fontSize * 0.9),
          w: 260,
          h,
          text: '',
          color: s.textColor,
          fontSize: s.fontSize,
          bold: s.bold,
          italic: s.italic,
          align: 'left',
          lineHeight,
          opacity: 1,
          rotation: 0,
        }
        editBeforeRef.current = st.snapshot()
        store.setState((prev) => ({ objects: [...prev.objects, obj], selectedIds: [obj.id] }))
        setEditingId(obj.id)
        store.getState().setTool('select')
        break
      }
      case 'image': {
        imagePointRef.current = p
        fileInputRef.current?.click()
        break
      }
      case 'signature': {
        setSignaturePoint(p)
        break
      }
      case 'eraser': {
        editBeforeRef.current = st.snapshot()
        dragRef.current = { kind: 'draw', tool: 'eraser' }
        eraseAt(p)
        break
      }
    }
    scheduleDraw()
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current
    if (drag.kind === 'none' || !view) return
    const st = store.getState()

    if (drag.kind === 'pan') {
      setPan({
        x: drag.startPan.x + (e.clientX - drag.startClient.x),
        y: drag.startPan.y + (e.clientY - drag.startClient.y),
      })
      return
    }

    const p = getPagePoint(e)

    if (drag.kind === 'draw') {
      const d = draftRef.current
      if (d) {
        if (d.type === 'path' || d.type === 'highlight') {
          const last = d.points[d.points.length - 1]
          if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 1.2 / view.ds) d.points.push(p)
        } else if (d.type === 'rect' || d.type === 'ellipse' || d.type === 'cleanup') {
          if (e.shiftKey) {
            const s = Math.max(Math.abs(p.x - d.x), Math.abs(p.y - d.y))
            d.w = Math.sign(p.x - d.x) * s
            d.h = Math.sign(p.y - d.y) * s
          } else {
            d.w = p.x - d.x
            d.h = p.y - d.y
          }
        } else if (d.type === 'line' || d.type === 'arrow') {
          d.x2 = p.x
          d.y2 = p.y
          if (e.shiftKey) {
            const ang = Math.atan2(p.y - d.y1, p.x - d.x1)
            const snap = (Math.round(ang / (Math.PI / 4)) * Math.PI) / 4
            const len = Math.hypot(p.x - d.x1, p.y - d.y1)
            d.x2 = d.x1 + Math.cos(snap) * len
            d.y2 = d.y1 + Math.sin(snap) * len
          }
        }
      } else if (drag.tool === 'eraser') {
        eraseAt(p)
      }
      scheduleDraw()
      return
    }

    if (drag.kind === 'move') {
      const dx = p.x - drag.last.x
      const dy = p.y - drag.last.y
      const ids = st.selectedIds
      store.setState((prev) => ({
        objects: prev.objects.map((o) => (ids.includes(o.id) ? translateObject(o, dx, dy) : o)),
      }))
      drag.last = p
      return
    }

    if (drag.kind === 'resize') {
      const nb = applyHandle(drag.handle, drag.oldBounds, p, e.shiftKey)
      const map = new Map(drag.originals.map((o) => [o.id, o]))
      store.setState((prev) => ({
        objects: prev.objects.map((o) =>
          map.has(o.id) ? resizeObject(map.get(o.id)!, drag.oldBounds, nb) : o,
        ),
      }))
      return
    }

    if (drag.kind === 'rotate') {
      const ang = Math.atan2(p.y - drag.center.y, p.x - drag.center.x)
      let deg = drag.startRotation + ((ang - drag.startAngle) * 180) / Math.PI
      if (e.shiftKey) deg = Math.round(deg / 15) * 15
      store.getState().updateObject(drag.id, { rotation: deg })
      return
    }

    if (drag.kind === 'marquee') {
      drag.current = p
      scheduleDraw()
      return
    }
  }

  const onPointerUp = () => {
    const drag = dragRef.current
    const st = store.getState()
    if (drag.kind === 'draw') {
      const d = draftRef.current
      if (d) {
        const valid =
          (d.type === 'path' || d.type === 'highlight'
            ? d.points.length > 1
            : d.type === 'line' || d.type === 'arrow'
              ? Math.hypot(d.x2 - d.x1, d.y2 - d.y1) > 2
              : Math.abs((d as any).w) > 2 && Math.abs((d as any).h) > 2)
        draftRef.current = null
        if (valid) st.addObject(d)
      } else if (drag.tool === 'eraser' && editBeforeRef.current) {
        st.commit(editBeforeRef.current)
      }
    } else if (drag.kind === 'move' || drag.kind === 'resize' || drag.kind === 'rotate') {
      if (editBeforeRef.current) st.commit(editBeforeRef.current)
    } else if (drag.kind === 'marquee') {
      const a = drag.start
      const b = drag.current
      const rect = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }
      const hits = objectsOnPage()
        .filter((o) => {
          const ob = objectBounds(o)
          return !(ob.x > rect.x + rect.w || ob.x + ob.w < rect.x || ob.y > rect.y + rect.h || ob.y + ob.h < rect.y)
        })
        .map((o) => o.id)
      st.select(drag.additive ? [...new Set([...st.selectedIds, ...hits])] : hits)
    }
    editBeforeRef.current = null
    dragRef.current = { kind: 'none' }
    scheduleDraw()
  }

  const eraseAt = (p: Point) => {
    const objs = objectsOnPage()
    const toRemove: string[] = []
    for (const o of objs) if (hitTest(o, p, 8 / view!.ds)) toRemove.push(o.id)
    if (toRemove.length) {
      store.setState((prev) => ({ objects: prev.objects.filter((o) => !toRemove.includes(o.id)) }))
    }
  }

  const applyHandle = (handle: HandleId, b: Bounds, p: Point, keepRatio: boolean): Bounds => {
    let { x, y, w, h } = b
    const right = b.x + b.w
    const bottom = b.y + b.h
    if (handle.includes('w')) {
      x = p.x
      w = right - p.x
    }
    if (handle.includes('e')) {
      w = p.x - b.x
    }
    if (handle.includes('n')) {
      y = p.y
      h = bottom - p.y
    }
    if (handle.includes('s')) {
      h = p.y - b.y
    }
    if (keepRatio && b.w && b.h) {
      const ratio = b.w / b.h
      if (Math.abs(w) / Math.abs(h || 1) > ratio) h = (Math.sign(h) || 1) * (Math.abs(w) / ratio)
      else w = (Math.sign(w) || 1) * Math.abs(h) * ratio
    }
    // normalize negatives
    if (w < 0) {
      x = x + w
      w = -w
    }
    if (h < 0) {
      y = y + h
      h = -h
    }
    return { x, y, w: Math.max(1, w), h: Math.max(1, h) }
  }

  // ── wheel: zoom (ctrl) / pan ──────────────────────────────────────────────
  const onWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      const rect = canvasRef.current!.getBoundingClientRect()
      const cx = e.clientX - rect.left
      const cy = e.clientY - rect.top
      const factor = Math.exp(-e.deltaY * 0.0015)
      const oldZoom = zoom
      const newZoom = Math.max(0.1, Math.min(8, oldZoom * factor))
      // keep cursor anchored
      setPan((prev) => ({
        x: cx - ((cx - prev.x) * newZoom) / oldZoom,
        y: cy - ((cy - prev.y) * newZoom) / oldZoom,
      }))
      store.getState().setZoom(newZoom)
    } else {
      setPan((prev) => ({ x: prev.x - e.deltaX, y: prev.y - e.deltaY }))
    }
  }

  // ── text editing overlay ───────────────────────────────────────────────────
  useEffect(() => {
    if (!editingId) return
    const raf = requestAnimationFrame(() => {
      const textarea = textareaRef.current
      if (!textarea) return
      textarea.focus({ preventScroll: true })
      const end = textarea.value.length
      textarea.setSelectionRange(end, end)
    })
    return () => cancelAnimationFrame(raf)
  }, [editingId])

  const commitTextEdit = useCallback(() => {
    const id = editingId
    if (!id) return
    const st = store.getState()
    const obj = st.objects.find((o) => o.id === id)
    setEditingId(null)
    if (!obj) return
    if (obj.type === 'text' && obj.text.trim() === '') {
      // remove empty text and drop its history entry
      store.setState((prev) => ({ objects: prev.objects.filter((o) => o.id !== id), selectedIds: [] }))
    } else if (editBeforeRef.current) {
      st.commit(editBeforeRef.current)
    }
    editBeforeRef.current = null
  }, [editingId, store])

  // space-to-pan
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTyping(e)) {
        e.preventDefault()
        setSpaceDown(true)
      }
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  const onFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !imagePointRef.current) return
    const dataUrl = await new Promise<string>((res) => {
      const r = new FileReader()
      r.onload = () => res(r.result as string)
      r.readAsDataURL(file)
    })
    const img = await loadImage(dataUrl)
    await preloadImage(dataUrl)
    const maxW = page ? page.width * 0.6 : 300
    const ratio = img.naturalHeight / img.naturalWidth
    const w = Math.min(maxW, img.naturalWidth * 0.75)
    const p = imagePointRef.current
    store.getState().addObject({
      id: nanoid(10),
      page: current,
      type: 'image',
      x: p.x,
      y: p.y,
      w,
      h: w * ratio,
      src: dataUrl,
      opacity: 1,
      rotation: 0,
    })
    store.getState().setTool('select')
  }

  const placeSignature = async (src: string, aspectRatio: number) => {
    if (!signaturePoint) return
    await preloadImage(src)
    const maxW = page ? page.width * 0.45 : 240
    const w = Math.min(maxW, 220)
    const h = w / Math.max(0.1, aspectRatio)
    store.getState().addObject({
      id: nanoid(10),
      page: current,
      type: 'signature',
      x: signaturePoint.x,
      y: Math.max(0, signaturePoint.y - h * 0.72),
      w,
      h,
      src,
      opacity: 1,
      rotation: 0,
    })
    setSignaturePoint(null)
    store.getState().setTool('select')
    store.getState().setStatus('Signature added. Drag or resize it to align with the line.')
  }

  const editPos = editingObj && view ? view.toCanvas({ x: editingObj.x, y: editingObj.y }) : null

  const cursor =
    tool === 'pan' || spaceDown
      ? 'grab'
      : tool === 'select'
        ? 'default'
        : tool === 'text'
          ? 'text'
          : 'crosshair'

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-ink-900 checker"
      style={{ touchAction: 'none' }}
    >
      {!page && (
        <div className="flex h-full w-full items-center justify-center">
          <EmptyState />
        </div>
      )}
      <canvas
        ref={canvasRef}
        className="absolute inset-0"
        style={{ cursor }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        onDoubleClick={(e) => {
          if (!view) return
          const rect = canvasRef.current!.getBoundingClientRect()
          const p = view.toPage({ x: e.clientX - rect.left, y: e.clientY - rect.top })
          const objs = objectsOnPage()
          for (let i = objs.length - 1; i >= 0; i--) {
            if (objs[i].type === 'text' && hitTest(objs[i], p, 6 / view.ds)) {
              editBeforeRef.current = store.getState().snapshot()
              store.getState().selectOne(objs[i].id)
              setEditingId(objs[i].id)
              return
            }
          }
        }}
      />
      {editingObj && editPos && view && (
        <textarea
          ref={textareaRef}
          className="absolute z-10 resize-none overflow-hidden border border-forge bg-white/95 px-1 py-0 leading-tight text-black shadow-panel outline-none"
          style={{
            left: editPos.x,
            top: editPos.y,
            width: editingObj.w * view.ds,
            height: Math.max(editingObj.h ?? editingObj.fontSize * 1.25, editingObj.fontSize * 1.25) * view.ds,
            fontSize: editingObj.fontSize * view.ds,
            fontFamily: 'Inter, system-ui, Arial, sans-serif',
            fontWeight: editingObj.bold ? 700 : 400,
            fontStyle: editingObj.italic ? 'italic' : 'normal',
            textAlign: editingObj.align,
            color: editingObj.color,
            lineHeight: editingObj.lineHeight ?? 1.25,
            transformOrigin: 'top left',
          }}
          value={editingObj.text}
          onChange={(e) => {
            const nextText = e.target.value
            const minH = editingObj.fontSize * (editingObj.lineHeight ?? 1.25)
            const nextH = Math.max(minH, e.currentTarget.scrollHeight / view.ds)
            store.setState((prev) => ({
              objects: prev.objects.map((o) =>
                o.id === editingId ? ({ ...o, text: nextText, h: nextH } as EditorObject) : o,
              ),
            }))
          }}
          onBlur={commitTextEdit}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              ;(e.target as HTMLTextAreaElement).blur()
            } else if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              ;(e.target as HTMLTextAreaElement).blur()
            }
            e.stopPropagation()
          }}
        />
      )}
      {signaturePoint && (
        <SignatureDialog
          onCancel={() => setSignaturePoint(null)}
          onInsert={placeSignature}
        />
      )}
      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={onFilePicked} />
    </div>
  )
}

interface ViewLike {
  ds: number
  toCanvas: (p: Point) => Point
  toPage: (p: Point) => Point
}

function drawSelection(ctx: CanvasRenderingContext2D, selected: EditorObject[], view: ViewLike) {
  const b = unionBounds(selected.map(objectBounds))
  const corners: Point[] = [
    { x: b.x, y: b.y },
    { x: b.x + b.w, y: b.y },
    { x: b.x + b.w, y: b.y + b.h },
    { x: b.x, y: b.y + b.h },
  ].map(view.toCanvas)
  ctx.save()
  ctx.strokeStyle = '#ff6b3d'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(corners[0].x, corners[0].y)
  for (let i = 1; i < corners.length; i++) ctx.lineTo(corners[i].x, corners[i].y)
  ctx.closePath()
  ctx.stroke()

  // handle squares
  const handlePts: Point[] = [
    { x: b.x, y: b.y },
    { x: b.x + b.w / 2, y: b.y },
    { x: b.x + b.w, y: b.y },
    { x: b.x + b.w, y: b.y + b.h / 2 },
    { x: b.x + b.w, y: b.y + b.h },
    { x: b.x + b.w / 2, y: b.y + b.h },
    { x: b.x, y: b.y + b.h },
    { x: b.x, y: b.y + b.h / 2 },
  ]
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#ff6b3d'
  for (const hp of handlePts) {
    const c = view.toCanvas(hp)
    ctx.beginPath()
    ctx.rect(c.x - HANDLE / 2, c.y - HANDLE / 2, HANDLE, HANDLE)
    ctx.fill()
    ctx.stroke()
  }
  if (selected.length === 1) {
    const top = view.toCanvas({ x: b.x + b.w / 2, y: b.y })
    ctx.beginPath()
    ctx.moveTo(top.x, top.y)
    ctx.lineTo(top.x, top.y - ROTATE_OFFSET)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(top.x, top.y - ROTATE_OFFSET, HANDLE / 2 + 1, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}

function EmptyState() {
  return (
    <div className="select-none text-center text-ink-400">
      <div className="text-5xl">📄</div>
      <p className="mt-3 text-sm">Open a file or create a blank page to begin</p>
    </div>
  )
}

function dist(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement
  return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
}
