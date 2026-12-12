'use client'

import { useRef } from 'react'
import { fillText } from '@/lib/labels/rows'
import type { LabelElement } from '@/lib/labels/types'

const PT_TO_MM = 0.3528
const snap = (v: number) => Math.round(v * 2) / 2

type Props = {
  elements: LabelElement[]
  widthMm: number
  heightMm: number
  /** Pixels per millimetre. */
  scale: number
  selectedId: string | null
  values: Record<string, string>
  preview: boolean
  barcodeValue: string
  showBarcode: boolean
  onSelect: (id: string | null) => void
  onChange: (id: string, patch: Partial<LabelElement>) => void
}

function Bars({ value }: { value: string }) {
  const bars: number[] = []
  for (let i = 0; i < 48; i++) bars.push(((value.charCodeAt(i % Math.max(value.length, 1)) || 7) + i * 3) % 3)
  return (
    <svg width="100%" height="100%" viewBox="0 0 96 20" preserveAspectRatio="none" aria-label="Code 128 barcode">
      {bars.map((w, i) => (
        <rect key={i} x={i * 2} y={0} width={w === 0 ? 0.6 : w === 1 ? 1 : 1.6} height={20} fill="currentColor" />
      ))}
    </svg>
  )
}

export function LabelCanvas({ elements, widthMm, heightMm, scale, selectedId, values, preview, barcodeValue, showBarcode, onSelect, onChange }: Props) {
  const drag = useRef<{ id: string; mode: 'move' | 'resize'; sx: number; sy: number; ox: number; oy: number; ow: number; oh: number } | null>(null)

  const start = (event: React.PointerEvent, el: LabelElement, mode: 'move' | 'resize') => {
    event.stopPropagation()
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
    onSelect(el.id)
    drag.current = { id: el.id, mode, sx: event.clientX, sy: event.clientY, ox: el.x, oy: el.y, ow: el.w, oh: el.h }
  }

  const move = (event: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = (event.clientX - d.sx) / scale
    const dy = (event.clientY - d.sy) / scale
    if (d.mode === 'move') onChange(d.id, { x: snap(d.ox + dx), y: snap(d.oy + dy) })
    else onChange(d.id, { w: Math.max(0.5, snap(d.ow + dx)), h: Math.max(0.5, snap(d.oh + dy)) })
  }

  return (
    <div
      onPointerDown={() => onSelect(null)}
      style={{
        position: 'relative',
        width: widthMm * scale,
        height: heightMm * scale,
        background: '#fff',
        boxShadow: '0 0 0 1px #d9d9d9, 0 6px 20px rgba(0,0,0,.08)',
        overflow: 'hidden',
        color: '#000',
        touchAction: 'none',
      }}
    >
      {elements
        .filter((el) => showBarcode || el.kind !== 'barcode')
        .map((el) => {
          const selected = el.id === selectedId
          const text = el.kind === 'text' ? (preview ? fillText(el.text ?? '', values) : el.text ?? '') : ''
          return (
            <div
              key={el.id}
              onPointerDown={(e) => start(e, el, 'move')}
              onPointerMove={move}
              onPointerUp={() => (drag.current = null)}
              style={{
                position: 'absolute',
                left: el.x * scale,
                top: el.y * scale,
                width: el.w * scale,
                height: el.kind === 'line' ? 0 : el.h * scale,
                cursor: 'move',
                outline: selected ? '1.5px solid #1d39c4' : 'none',
                outlineOffset: 1,
                border: el.kind === 'rect' ? `${Math.max(1, (el.stroke ?? 0.3) * scale)}px solid #000` : undefined,
                borderTop: el.kind === 'line' ? `${Math.max(1, (el.stroke ?? 0.3) * scale)}px solid #000` : undefined,
                boxSizing: 'border-box',
                fontFamily: 'Verdana, Arial, sans-serif',
                fontSize: (el.fontSize ?? 8) * PT_TO_MM * scale,
                fontWeight: el.bold ? 700 : 400,
                textAlign: el.align ?? 'left',
                lineHeight: 1.05,
                whiteSpace: 'pre',
                overflow: 'hidden',
                userSelect: 'none',
              }}
            >
              {el.kind === 'text' ? text : null}
              {el.kind === 'barcode' ? <Bars value={preview ? fillText(barcodeValue, values) : barcodeValue} /> : null}
              {selected && el.kind !== 'line' ? (
                <span
                  onPointerDown={(e) => start(e, el, 'resize')}
                  onPointerMove={move}
                  onPointerUp={() => (drag.current = null)}
                  style={{ position: 'absolute', right: -1, bottom: -1, width: 9, height: 9, background: '#1d39c4', cursor: 'nwse-resize' }}
                />
              ) : null}
            </div>
          )
        })}
    </div>
  )
}
