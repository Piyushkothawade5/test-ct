'use client'

import { useRef, useState } from 'react'
import { barcodeGeometry, barcodeLayout, barcodeRects } from '@/lib/labels/barcode'
import { fillText } from '@/lib/labels/rows'
import { PT_TO_MM, isStrokeOnly, shapePath, wrapText } from '@/lib/labels/shapes'
import { BARCODE_KINDS, type LabelElement } from '@/lib/labels/types'

const INK = '#000'
const SELECT = '#1677ff'
const FONT = 'Helvetica, Arial, sans-serif'

type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

type Props = {
  elements: LabelElement[]
  widthMm: number
  heightMm: number
  /** Pixels per millimetre. */
  scale: number
  selectedIds?: string[]
  values: Record<string, string>
  preview: boolean
  barcodeValue: string
  showBarcode: boolean
  /** Grid spacing in mm; 0 hides the grid. */
  grid?: number
  /** Snap moves and resizes to this step in mm. */
  snap?: number
  rulers?: boolean
  quietZones?: boolean
  onSelect?: (id: string | null, additive: boolean) => void
  onChange?: (id: string, patch: Partial<LabelElement>) => void
  /** Called once when a drag starts so the caller can record an undo step. */
  onBeginChange?: () => void
  onCursor?: (point: { x: number; y: number } | null) => void
}

let measureCtx: CanvasRenderingContext2D | null = null
function measure(text: string, sizeMm: number, bold: boolean): number {
  if (typeof document === 'undefined') return text.length * sizeMm * 0.55
  measureCtx ??= document.createElement('canvas').getContext('2d')
  if (!measureCtx) return text.length * sizeMm * 0.55
  measureCtx.font = `${bold ? 'bold ' : ''}100px ${FONT}`
  return (measureCtx.measureText(text).width / 100) * sizeMm
}

function ElementShape({ el, values, preview, fallbackBarcode, hidden }: { el: LabelElement; values: Record<string, string>; preview: boolean; fallbackBarcode: string; hidden?: boolean }) {
  const ink = el.reverse ? '#fff' : INK
  const background = el.reverse ? <rect x={el.x} y={el.y} width={el.w} height={Math.max(el.h, el.stroke ?? 0.3)} fill={INK} /> : null

  const path = shapePath(el)
  if (path) {
    const filled = el.filled && !isStrokeOnly(el)
    return (
      <>
        {background}
        <path d={path} fill={filled ? ink : 'none'} stroke={filled ? 'none' : ink} strokeWidth={el.stroke ?? 0.3} />
      </>
    )
  }

  if (el.kind === 'image') {
    return el.src ? (
      <image href={el.src} x={el.x} y={el.y} width={el.w} height={el.h} preserveAspectRatio="none" />
    ) : (
      <g>
        <rect x={el.x} y={el.y} width={el.w} height={el.h} fill="#fafafa" stroke="#bfbfbf" strokeWidth={0.2} strokeDasharray="1 0.6" />
        <text x={el.x + el.w / 2} y={el.y + el.h / 2} fontSize={Math.min(3, el.h / 3)} textAnchor="middle" dominantBaseline="middle" fill="#8c8c8c" fontFamily={FONT}>
          Image
        </text>
      </g>
    )
  }

  if (BARCODE_KINDS.includes(el.kind)) {
    const value = fillText(el.data ?? fallbackBarcode, values)
    const geometry = barcodeGeometry(el, value)
    if (!geometry) {
      return (
        <g>
          <rect x={el.x} y={el.y} width={el.w} height={el.h} fill="#fff1f0" stroke="#ff4d4f" strokeWidth={0.2} strokeDasharray="1 0.6" />
          <text x={el.x + el.w / 2} y={el.y + el.h / 2} fontSize={Math.min(2.5, el.h / 3)} textAnchor="middle" dominantBaseline="middle" fill="#cf1322" fontFamily={FONT}>
            {value ? 'Data not valid for this barcode' : 'No barcode data'}
          </text>
        </g>
      )
    }
    const layout = barcodeLayout(el)
    return (
      <g>
        {background}
        {barcodeRects(el, geometry).map((r, i) => (
          <rect key={i} x={el.x + r.x} y={el.y + r.y} width={r.w + 0.002} height={r.h + 0.002} fill={ink} />
        ))}
        {layout.showText ? (
          <text x={el.x + el.w / 2} y={el.y + layout.textY + layout.textH * 0.85 * 0.85} fontSize={layout.textH * 0.85} textAnchor="middle" fill={ink} fontFamily={FONT}>
            {preview ? value : el.data ?? fallbackBarcode}
          </text>
        ) : null}
      </g>
    )
  }

  const raw = el.text ?? ''
  const text = preview ? fillText(raw, values) : raw
  const bold = !!el.bold
  const base = (el.fontSize ?? 8) * PT_TO_MM
  let size = base
  let lines: string[]
  if (el.kind === 'textblock') {
    lines = wrapText(text, el.w, (s) => measure(s, base, bold))
  } else {
    lines = text.split('\n')
    const widest = Math.max(...lines.map((l) => measure(l, base, bold)), 0)
    if (el.fit && widest > el.w && el.w > 0) size = Math.max((3 * 25.4) / 72, (base * el.w) / widest)
  }
  if (hidden) return background
  if (el.kind === 'text' && el.stretch) {
    const natural = Math.max(...lines.map((l) => measure(l, base, bold)), 0)
    const sx = natural > 0 && el.w > 0 ? el.w / natural : 1
    return (
      <>
        {background}
        <text transform={`translate(${el.x} ${el.y}) scale(${sx} 1)`} fontSize={base} fontWeight={bold ? 700 : 400} fontFamily={FONT} fill={ink} style={{ whiteSpace: 'pre' }}>
          {lines.map((line, i) => (
            <tspan key={i} x={0} y={base * 0.85 + i * base * 1.15}>
              {line}
            </tspan>
          ))}
        </text>
      </>
    )
  }
  const anchor = el.align === 'center' ? 'middle' : el.align === 'right' ? 'end' : 'start'
  const tx = el.align === 'center' ? el.x + el.w / 2 : el.align === 'right' ? el.x + el.w : el.x
  return (
    <>
      {background}
      <text fontSize={size} fontWeight={bold ? 700 : 400} fontFamily={FONT} fill={ink} textAnchor={anchor} style={{ whiteSpace: 'pre' }}>
        {lines.map((line, i) => (
          <tspan key={i} x={tx} y={el.y + size * 0.85 + i * size * 1.15}>
            {line}
          </tspan>
        ))}
      </text>
    </>
  )
}

function quietZone(el: LabelElement, value: string) {
  const geometry = barcodeGeometry(el, value)
  if (!geometry) return null
  const unit = geometry.type === 'linear' ? el.w / geometry.modules : el.w / geometry.cols
  const modules = geometry.type === 'linear' ? 10 : el.kind === 'qrcode' ? 4 : el.kind === 'datamatrix' ? 1 : 2
  const q = unit * modules
  return { x: el.x - q, y: geometry.type === 'linear' ? el.y : el.y - q, w: el.w + q * 2, h: geometry.type === 'linear' ? el.h : el.h + q * 2 }
}

function Ruler({ lengthMm, scale, vertical }: { lengthMm: number; scale: number; vertical?: boolean }) {
  const ticks = []
  const every = scale < 3 ? 10 : 5
  for (let mm = 0; mm <= lengthMm; mm++) {
    const major = mm % every === 0
    const size = major ? 10 : mm % 5 === 0 ? 6 : 3
    if (!major && scale < 2) continue
    const p = mm * scale
    ticks.push(
      vertical ? (
        <g key={mm}>
          <line x1={18 - size} x2={18} y1={p} y2={p} stroke="#8c8c8c" strokeWidth={1} />
          {major ? (
            <text x={2} y={p + 9} fontSize={9} fill="#8c8c8c" fontFamily={FONT}>
              {mm}
            </text>
          ) : null}
        </g>
      ) : (
        <g key={mm}>
          <line x1={p} x2={p} y1={18 - size} y2={18} stroke="#8c8c8c" strokeWidth={1} />
          {major ? (
            <text x={p + 2} y={9} fontSize={9} fill="#8c8c8c" fontFamily={FONT}>
              {mm}
            </text>
          ) : null}
        </g>
      ),
    )
  }
  return (
    <svg
      width={vertical ? 18 : lengthMm * scale}
      height={vertical ? lengthMm * scale : 18}
      style={{ display: 'block', background: '#fafafa', overflow: 'visible' }}
      aria-hidden
    >
      {ticks}
    </svg>
  )
}

export function LabelCanvas({
  elements,
  widthMm,
  heightMm,
  scale,
  selectedIds = [],
  values,
  preview,
  barcodeValue,
  showBarcode,
  grid = 0,
  snap = 0,
  rulers = false,
  quietZones = false,
  onSelect,
  onChange,
  onBeginChange,
  onCursor,
}: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const cancelEdit = useRef(false)
  const drag = useRef<{
    mode: 'move' | Handle
    sx: number
    sy: number
    origin: Map<string, { x: number; y: number; w: number; h: number; rotation: number }>
    started: boolean
  } | null>(null)
  const interactive = !!onChange

  const toMm = (event: React.PointerEvent) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return { x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale }
  }
  const round = (v: number) => (snap > 0 ? Math.round(v / snap) * snap : Math.round(v * 10) / 10)

  const begin = (event: React.PointerEvent, el: LabelElement, mode: 'move' | Handle) => {
    if (!interactive) return
    event.stopPropagation()
    const additive = event.shiftKey || event.metaKey || event.ctrlKey
    let ids = selectedIds
    if (mode === 'move' && !selectedIds.includes(el.id)) {
      onSelect?.(el.id, additive)
      ids = additive ? [...selectedIds, el.id] : [el.id]
    } else if (mode === 'move' && additive) {
      onSelect?.(el.id, true)
      return
    }
    const origin = new Map<string, { x: number; y: number; w: number; h: number; rotation: number }>()
    for (const item of elements) {
      if ((mode === 'move' ? ids : [el.id]).includes(item.id)) origin.set(item.id, { x: item.x, y: item.y, w: item.w, h: item.h, rotation: item.rotation ?? 0 })
    }
    if (mode !== 'move' && el.kind === 'text' && !el.stretch) {
      // First resize: lock the box to the text's current width so nothing jumps.
      const shown = preview ? fillText(el.text ?? '', values) : el.text ?? ''
      const natural = Math.max(...shown.split('\n').map((l) => measure(l, (el.fontSize ?? 8) * PT_TO_MM, !!el.bold)), 0)
      const o = origin.get(el.id)
      if (o && natural > 0) {
        const shift = el.align === 'center' ? (o.w - natural) / 2 : el.align === 'right' ? o.w - natural : 0
        o.x += shift
        o.w = natural
        onChange?.(el.id, { x: o.x, w: natural, stretch: true })
      }
    }
    const p = toMm(event)
    drag.current = { mode, sx: p.x, sy: p.y, origin, started: false }
    svgRef.current?.setPointerCapture(event.pointerId)
  }

  const move = (event: React.PointerEvent) => {
    const p = toMm(event)
    onCursor?.({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 })
    const d = drag.current
    if (!d || !onChange) return
    let dx = p.x - d.sx
    let dy = p.y - d.sy
    if (!d.started) {
      if (Math.abs(dx) < 0.2 && Math.abs(dy) < 0.2) return
      d.started = true
      onBeginChange?.()
    }
    for (const [id, o] of d.origin) {
      if (d.mode === 'move') {
        onChange(id, { x: round(o.x + dx), y: round(o.y + dy) })
        continue
      }
      const rad = (-o.rotation * Math.PI) / 180
      ;[dx, dy] = [dx * Math.cos(rad) - dy * Math.sin(rad), dx * Math.sin(rad) + dy * Math.cos(rad)]
      const el = elements.find((e) => e.id === id)
      const lineOnly = el?.kind === 'line'
      let { x, y, w, h } = o
      if (d.mode.includes('e')) w = Math.max(0.5, round(o.w + dx))
      if (d.mode.includes('w')) {
        w = Math.max(0.5, round(o.w - dx))
        x = o.x + o.w - w
      }
      if (!lineOnly && d.mode.includes('s')) h = Math.max(0.5, round(o.h + dy))
      if (!lineOnly && d.mode.includes('n')) {
        h = Math.max(0.5, round(o.h - dy))
        y = o.y + o.h - h
      }
      if (el && (el.kind === 'qrcode' || el.kind === 'datamatrix') && d.mode.length === 2) h = w
      if (el?.kind === 'text') {
        // Width only stretches the text sideways; height only changes the glyph size.
        const changesHeight = d.mode.includes('n') || d.mode.includes('s')
        if (!changesHeight) {
          onChange(id, { x, w, stretch: true })
          continue
        }
        const fontSize = Math.max(3, Math.round((h / 1.15 / PT_TO_MM) * 10) / 10)
        const fitted = fontSize * PT_TO_MM * 1.15
        if (d.mode.includes('n')) y = o.y + o.h - fitted
        onChange(id, { x, y, w, h: fitted, fontSize, stretch: true })
        continue
      }
      onChange(id, { x, y, w, h })
    }
  }

  const end = (event: React.PointerEvent) => {
    drag.current = null
    if (svgRef.current?.hasPointerCapture(event.pointerId)) svgRef.current.releasePointerCapture(event.pointerId)
  }

  const handleSize = 8 / scale
  const selected = elements.filter((e) => selectedIds.includes(e.id))
  const single = selected.length === 1 ? selected[0] : null

  const svg = (
    <svg
      ref={svgRef}
      width={widthMm * scale}
      height={heightMm * scale}
      viewBox={`0 0 ${widthMm} ${heightMm}`}
      role="img"
      aria-label={`Label ${widthMm} by ${heightMm} mm`}
      style={{ display: 'block', background: '#fff', boxShadow: '0 1px 4px rgba(0,0,0,0.18)', overflow: 'visible', touchAction: 'none', userSelect: 'none' }}
      onPointerDown={(event) => {
        if (interactive && event.target === event.currentTarget) onSelect?.(null, false)
      }}
      onDoubleClick={(event) => {
        if (!interactive) return
        const rect = svgRef.current?.getBoundingClientRect()
        if (!rect) return
        const px = (event.clientX - rect.left) / scale
        const py = (event.clientY - rect.top) / scale
        const hit = [...elements].reverse().find((e) => (e.kind === 'text' || e.kind === 'textblock') && px >= e.x && px <= e.x + e.w && py >= e.y && py <= e.y + Math.max(e.h, 1))
        if (!hit) return
        drag.current = null
        cancelEdit.current = false
        onSelect?.(hit.id, false)
        setEditingId(hit.id)
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onPointerLeave={() => onCursor?.(null)}
    >
      {grid > 0 ? (
        <>
          <defs>
            <pattern id="label-grid" width={grid} height={grid} patternUnits="userSpaceOnUse">
              <path d={`M${grid} 0H0V${grid}`} fill="none" stroke="#e6e6e6" strokeWidth={1 / scale} />
            </pattern>
          </defs>
          <rect width={widthMm} height={heightMm} fill="url(#label-grid)" pointerEvents="none" />
        </>
      ) : null}

      {elements.map((el) => {
        if (BARCODE_KINDS.includes(el.kind) && !showBarcode) return null
        const rotation = el.rotation ?? 0
        const cx = el.x + el.w / 2
        const cy = el.y + el.h / 2
        const zone = quietZones && BARCODE_KINDS.includes(el.kind) ? quietZone(el, fillText(el.data ?? barcodeValue, values)) : null
        return (
          <g key={el.id} transform={rotation ? `rotate(${rotation} ${cx} ${cy})` : undefined}>
            {zone ? <rect {...zone} width={zone.w} height={zone.h} fill="#fa8c16" opacity={0.18} pointerEvents="none" /> : null}
            <ElementShape el={el} values={values} preview={preview} fallbackBarcode={barcodeValue} hidden={editingId === el.id} />
            {interactive && editingId !== el.id ? (
              <rect
                x={el.x - 0.4}
                y={el.y - 0.4}
                width={el.w + 0.8}
                height={Math.max(el.h, 0) + 0.8}
                fill="transparent"
                style={{ cursor: 'move' }}
                onPointerDown={(event) => begin(event, el, 'move')}
              >
                <title>{el.kind}</title>
              </rect>
            ) : null}
            {editingId === el.id ? (
              <foreignObject x={el.x} y={el.y} width={Math.max(el.w, 20)} height={Math.max(el.h, (el.fontSize ?? 8) * PT_TO_MM * 1.15)}>
                <textarea
                  autoFocus
                  defaultValue={el.text ?? ''}
                  aria-label="Edit text"
                  spellCheck={false}
                  onFocus={(event) => event.currentTarget.select()}
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing || event.keyCode === 229) return
                    if (event.key === 'Escape') {
                      cancelEdit.current = true
                      event.currentTarget.blur()
                    } else if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault()
                      event.currentTarget.blur()
                    }
                  }}
                  onBlur={(event) => {
                    const value = event.currentTarget.value
                    if (!cancelEdit.current && value !== (el.text ?? '')) {
                      onBeginChange?.()
                      onChange?.(el.id, { text: value })
                    }
                    setEditingId(null)
                  }}
                  style={{
                    width: '100%',
                    height: '100%',
                    boxSizing: 'border-box',
                    margin: 0,
                    padding: 0,
                    border: `${1 / scale}px solid ${SELECT}`,
                    outline: 'none',
                    resize: 'none',
                    overflow: 'hidden',
                    background: 'rgba(255,255,255,0.92)',
                    color: INK,
                    fontFamily: FONT,
                    fontWeight: el.bold ? 700 : 400,
                    fontSize: (el.fontSize ?? 8) * PT_TO_MM,
                    lineHeight: 1.15,
                    whiteSpace: el.kind === 'text' ? 'pre' : 'pre-wrap',
                    textAlign: el.align ?? 'left',
                    userSelect: 'text',
                  }}
                />
              </foreignObject>
            ) : null}
          </g>
        )
      })}

      {interactive
        ? selected.map((el) => {
            const rotation = el.rotation ?? 0
            const cx = el.x + el.w / 2
            const cy = el.y + el.h / 2
            const handles: [Handle, number, number][] =
              el.kind === 'line'
                ? [
                    ['w', el.x, el.y],
                    ['e', el.x + el.w, el.y],
                  ]
                : [
                    ['nw', el.x, el.y],
                    ['n', cx, el.y],
                    ['ne', el.x + el.w, el.y],
                    ['e', el.x + el.w, cy],
                    ['se', el.x + el.w, el.y + el.h],
                    ['s', cx, el.y + el.h],
                    ['sw', el.x, el.y + el.h],
                    ['w', el.x, cy],
                  ]
            return (
              <g key={`sel-${el.id}`} transform={rotation ? `rotate(${rotation} ${cx} ${cy})` : undefined}>
                <rect x={el.x} y={el.y} width={el.w} height={Math.max(el.h, 0.01)} fill="none" stroke={SELECT} strokeWidth={1.5 / scale} strokeDasharray={`${4 / scale} ${3 / scale}`} pointerEvents="none" />
                {single
                  ? handles.map(([name, hx, hy]) => (
                      <rect
                        key={name}
                        x={hx - handleSize / 2}
                        y={hy - handleSize / 2}
                        width={handleSize}
                        height={handleSize}
                        fill="#fff"
                        stroke={SELECT}
                        strokeWidth={1.5 / scale}
                        style={{ cursor: `${name}-resize` }}
                        onPointerDown={(event) => begin(event, el, name)}
                      />
                    ))
                  : null}
              </g>
            )
          })
        : null}
    </svg>
  )

  if (!rulers) return svg
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '18px auto', gridTemplateRows: '18px auto', gap: 4 }}>
      <div />
      <Ruler lengthMm={widthMm} scale={scale} />
      <Ruler lengthMm={heightMm} scale={scale} vertical />
      {svg}
    </div>
  )
}
