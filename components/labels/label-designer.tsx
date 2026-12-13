'use client'

import { useCallback, useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { App, Button, Divider, Empty, Flex, Input, InputNumber, Segmented, Select, Space, Switch, Tag, Tooltip, Typography } from 'antd'
import {
  ArrowLeftOutlined,
  CopyOutlined,
  DeleteOutlined,
  DownloadOutlined,
  FullscreenExitOutlined,
  FullscreenOutlined,
  RedoOutlined,
  ReloadOutlined,
  SaveOutlined,
  ScissorOutlined,
  SnippetsOutlined,
  UndoOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
} from '@ant-design/icons'
import {
  AlignHorizontalSpaceBetween,
  AlignVerticalSpaceBetween,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  BringToFront,
  Grid3x3,
  Magnet,
  PanelLeft,
  PanelRight,
  Ruler,
  ScanLine,
  SendToBack,
} from 'lucide-react'
import { saveLabelTemplateAction } from '@/app/actions/labels'
import { defaultElements, newId } from '@/lib/labels/defaults'
import type { LabelElement, LabelTemplate } from '@/lib/labels/types'
import { ELEMENT_GROUPS, describe, kindInfo } from './element-catalog'
import { ElementProperties } from './element-properties'
import { LabelCanvas } from './label-canvas'

type Props = {
  items: string[]
  itemCode: string | null
  tiId: number | null
  template: LabelTemplate | null
  values: Record<string, string> | null
  sourceNote: string | null
}

type Doc = { past: LabelElement[][]; present: LabelElement[]; future: LabelElement[][] }
type Align = 'left' | 'hcenter' | 'right' | 'top' | 'vmiddle' | 'bottom'

const BASE_PX_PER_MM = 6
const ZOOMS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4]
const MAX_IMAGE_BYTES = 280_000
const BORDER = '1px solid #f0f0f0'

function ToolButton({ title, icon, onClick, disabled, active, danger }: { title: string; icon: React.ReactNode; onClick: () => void; disabled?: boolean; active?: boolean; danger?: boolean }) {
  return (
    <Tooltip title={title}>
      <Button type={active ? 'primary' : 'text'} ghost={active} size="small" aria-label={title} aria-pressed={active} icon={icon} onClick={onClick} disabled={disabled} danger={danger} />
    </Tooltip>
  )
}

export function LabelDesigner({ items, itemCode, tiId, template, values, sourceNote }: Props) {
  const router = useRouter()
  const { message } = App.useApp()
  const [pending, startTransition] = useTransition()
  const rootRef = useRef<HTMLDivElement>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const imageTarget = useRef<string | null>(null)

  const [doc, setDoc] = useState<Doc>({ past: [], present: template?.elements ?? [], future: [] })
  const elements = doc.present
  const [widthMm, setWidthMm] = useState(template?.widthMm ?? 100)
  const [heightMm, setHeightMm] = useState(template?.heightMm ?? 35)
  const [requiresLabel, setRequiresLabel] = useState(template?.requiresLabel ?? true)
  const [requiresBarcode, setRequiresBarcode] = useState(template?.requiresBarcode ?? false)
  const [barcodeValue, setBarcodeValue] = useState(template?.barcodeValue ?? '{{serial}}')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [clipboard, setClipboard] = useState<LabelElement[]>([])
  const [dirty, setDirty] = useState(false)

  const [mode, setMode] = useState<'design' | 'source'>('design')
  const [source, setSource] = useState('')
  const [zoom, setZoom] = useState(1)
  const [preview, setPreview] = useState(true)
  const [showGrid, setShowGrid] = useState(true)
  const [gridSize, setGridSize] = useState(1)
  const [snap, setSnap] = useState(true)
  const [rulers, setRulers] = useState(true)
  const [quietZones, setQuietZones] = useState(false)
  const [leftOpen, setLeftOpen] = useState(true)
  const [rightOpen, setRightOpen] = useState(true)
  const [leftTab, setLeftTab] = useState<'elements' | 'outline'>('elements')
  const [fullscreen, setFullscreen] = useState(false)
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null)

  const selected = elements.filter((e) => selectedIds.includes(e.id))
  const single = selected.length === 1 ? selected[0] : null
  const scale = BASE_PX_PER_MM * zoom

  const change = useCallback((fn: (list: LabelElement[]) => LabelElement[], record = true) => {
    setDoc((d) => ({ past: record ? [...d.past.slice(-99), d.present] : d.past, present: fn(d.present), future: record ? [] : d.future }))
    setDirty(true)
  }, [])
  const patch = (id: string, p: Partial<LabelElement>, record = true) => change((list) => list.map((e) => (e.id === id ? { ...e, ...p } : e)), record)

  const undo = useCallback(() => setDoc((d) => (d.past.length ? { past: d.past.slice(0, -1), present: d.past[d.past.length - 1], future: [d.present, ...d.future] } : d)), [])
  const redo = useCallback(() => setDoc((d) => (d.future.length ? { past: [...d.past, d.present], present: d.future[0], future: d.future.slice(1) } : d)), [])

  const select = (id: string | null, additive: boolean) => {
    if (!id) return setSelectedIds([])
    setSelectedIds((ids) => (additive ? (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]) : [id]))
  }

  const insert = (list: Omit<LabelElement, 'id'>[]) => {
    const created = list.map((el) => ({ ...el, id: newId() }) as LabelElement)
    change((current) => [...current, ...created])
    setSelectedIds(created.map((c) => c.id))
    return created
  }

  const addKind = (create: () => Omit<LabelElement, 'id'>) => {
    const base = create()
    const el = { ...base, x: Math.max(0, Math.min(base.x, widthMm - base.w)), y: Math.max(0, Math.min(base.y, heightMm - Math.max(base.h, 1))) }
    if (['barcode', 'qrcode', 'datamatrix', 'pdf417'].includes(el.kind)) setRequiresBarcode(true)
    const [created] = insert([el])
    if (el.kind === 'image') {
      imageTarget.current = created.id
      fileRef.current?.click()
    }
  }

  const removeSelected = useCallback(() => {
    if (!selectedIds.length) return
    change((list) => list.filter((e) => !selectedIds.includes(e.id)))
    setSelectedIds([])
  }, [selectedIds, change])
  const copy = useCallback(() => selected.length && setClipboard(selected), [selected])
  const cut = () => {
    copy()
    removeSelected()
  }
  const paste = useCallback(() => {
    if (clipboard.length) insert(clipboard.map(({ id: _id, ...rest }) => ({ ...rest, x: rest.x + 2, y: rest.y + 2 })))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipboard])

  const align = (to: Align) => {
    if (!selected.length) return
    const bounds =
      selected.length > 1
        ? {
            left: Math.min(...selected.map((e) => e.x)),
            top: Math.min(...selected.map((e) => e.y)),
            right: Math.max(...selected.map((e) => e.x + e.w)),
            bottom: Math.max(...selected.map((e) => e.y + e.h)),
          }
        : { left: 0, top: 0, right: widthMm, bottom: heightMm }
    change((list) =>
      list.map((e) => {
        if (!selectedIds.includes(e.id)) return e
        if (to === 'left') return { ...e, x: bounds.left }
        if (to === 'right') return { ...e, x: bounds.right - e.w }
        if (to === 'hcenter') return { ...e, x: (bounds.left + bounds.right) / 2 - e.w / 2 }
        if (to === 'top') return { ...e, y: bounds.top }
        if (to === 'bottom') return { ...e, y: bounds.bottom - e.h }
        return { ...e, y: (bounds.top + bounds.bottom) / 2 - e.h / 2 }
      }),
    )
  }
  const distribute = (axis: 'x' | 'y') => {
    if (selected.length < 3) return
    const size = axis === 'x' ? 'w' : 'h'
    const sorted = [...selected].sort((a, b) => a[axis] - b[axis])
    const start = sorted[0][axis]
    const end = Math.max(...sorted.map((e) => e[axis] + e[size]))
    const gap = (end - start - sorted.reduce((sum, e) => sum + e[size], 0)) / (sorted.length - 1)
    const positions = new Map<string, number>()
    let cursor = start
    for (const e of sorted) {
      positions.set(e.id, Math.round(cursor * 100) / 100)
      cursor += e[size] + gap
    }
    change((list) => list.map((e) => (positions.has(e.id) ? { ...e, [axis]: positions.get(e.id)! } : e)))
  }
  const arrange = (front: boolean) =>
    change((list) => {
      const picked = list.filter((e) => selectedIds.includes(e.id))
      const rest = list.filter((e) => !selectedIds.includes(e.id))
      return front ? [...rest, ...picked] : [...picked, ...rest]
    })

  const fit = useCallback(() => {
    const area = areaRef.current
    if (!area) return
    const available = Math.min((area.clientWidth - 96) / (widthMm * BASE_PX_PER_MM), (area.clientHeight - 96) / (heightMm * BASE_PX_PER_MM))
    setZoom(Math.max(0.25, Math.min(4, Math.round(available * 100) / 100)))
  }, [widthMm, heightMm])
  const stepZoom = (dir: 1 | -1) => setZoom((z) => (dir > 0 ? ZOOMS.find((s) => s > z + 0.001) ?? 4 : [...ZOOMS].reverse().find((s) => s < z - 0.001) ?? 0.25))

  useEffect(() => {
    if (template) fit()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const onChangeFs = () => setFullscreen(document.fullscreenElement === rootRef.current)
    document.addEventListener('fullscreenchange', onChangeFs)
    return () => document.removeEventListener('fullscreenchange', onChangeFs)
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (mode !== 'design' || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable) return
      const mod = event.metaKey || event.ctrlKey
      const key = event.key.toLowerCase()
      if (mod && key === 'z') {
        event.preventDefault()
        if (event.shiftKey) redo()
        else undo()
      } else if (mod && key === 'y') {
        event.preventDefault()
        redo()
      } else if (mod && key === 'c') copy()
      else if (mod && key === 'x') {
        copy()
        removeSelected()
      } else if (mod && key === 'v') paste()
      else if (mod && key === 'a') {
        event.preventDefault()
        setSelectedIds(elements.map((e) => e.id))
      } else if (mod && key === 'd' && selected.length) {
        event.preventDefault()
        insert(selected.map(({ id: _id, ...rest }) => ({ ...rest, x: rest.x + 2, y: rest.y + 2 })))
      } else if (key === 'escape') setSelectedIds([])
      else if ((key === 'delete' || key === 'backspace') && selectedIds.length) {
        event.preventDefault()
        removeSelected()
      } else if (key.startsWith('arrow') && selectedIds.length) {
        event.preventDefault()
        const step = event.shiftKey ? 2 : snap ? gridSize : 0.5
        const dx = key === 'arrowleft' ? -step : key === 'arrowright' ? step : 0
        const dy = key === 'arrowup' ? -step : key === 'arrowdown' ? step : 0
        change((list) => list.map((e) => (selectedIds.includes(e.id) ? { ...e, x: e.x + dx, y: e.y + dy } : e)))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, selectedIds, elements, clipboard, snap, gridSize])

  const onImageFile = (file: File | undefined) => {
    const id = imageTarget.current
    imageTarget.current = null
    if (fileRef.current) fileRef.current.value = ''
    if (!file || !id) return
    if (!/^image\/(png|jpeg)$/.test(file.type)) return message.error('Choose a PNG or JPEG image.')
    if (file.size > MAX_IMAGE_BYTES) return message.error('Images must be smaller than 270 KB.')
    const reader = new FileReader()
    reader.onload = () => {
      const src = String(reader.result)
      const img = new Image()
      img.onload = () => {
        const el = elements.find((e) => e.id === id)
        const w = el?.w ?? 12
        patch(id, { src, h: Math.round(((w * img.naturalHeight) / img.naturalWidth) * 10) / 10 })
      }
      img.src = src
    }
    reader.readAsDataURL(file)
  }

  const save = () =>
    startTransition(async () => {
      if (!itemCode) return
      const result = await saveLabelTemplateAction({
        itemCode,
        widthMm,
        heightMm,
        requiresLabel,
        requiresBarcode,
        barcodeValue,
        printerName: template?.printerName ?? null,
        elements,
      })
      if (!result.ok) {
        message.error(result.error)
        return
      }
      setDirty(false)
      message.success(`Template saved for ${itemCode} (rows-${String(result.rowCount).padStart(2, '0')}).`)
      router.refresh()
    })

  const download = async () => {
    if (!values) return
    try {
      const { renderLabelPdf } = await import('@/lib/labels/pdf')
      const bytes = await renderLabelPdf({ widthMm, heightMm, elements, barcodeValue, showBarcode: requiresBarcode }, [values])
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `${itemCode ?? 'label'}-label.pdf`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
    } catch {
      message.error('Could not build the PDF.')
    }
  }

  const resetLayout = () => {
    if (!template) return
    change(() => defaultElements(template.rowCount, widthMm, heightMm))
    setSelectedIds([])
  }

  const openSource = () => {
    setSource(JSON.stringify({ widthMm, heightMm, barcodeValue, elements }, null, 2))
    setMode('source')
  }
  const applySource = () => {
    try {
      const parsed = JSON.parse(source) as { widthMm?: number; heightMm?: number; barcodeValue?: string; elements?: LabelElement[] }
      if (!Array.isArray(parsed.elements) || parsed.elements.some((e) => typeof e !== 'object' || typeof e.kind !== 'string' || typeof e.x !== 'number')) throw new Error()
      if (typeof parsed.widthMm === 'number') setWidthMm(parsed.widthMm)
      if (typeof parsed.heightMm === 'number') setHeightMm(parsed.heightMm)
      if (typeof parsed.barcodeValue === 'string') setBarcodeValue(parsed.barcodeValue)
      change(() => parsed.elements!.map((e) => ({ ...e, id: e.id || newId() })))
      setSelectedIds([])
      setMode('design')
      message.success('Source applied.')
    } catch {
      message.error('The source is not valid label JSON.')
    }
  }

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen()
    else rootRef.current?.requestFullscreen()
  }

  const chooseItem = (code: string) => router.push(`/label-designer?item=${encodeURIComponent(code)}${tiId ? `&ti=${tiId}` : ''}`)
  const ready = !!itemCode && !!template && !!values

  return (
    <Flex ref={rootRef} vertical style={{ height: '100vh', background: '#fff' }}>
      <input ref={fileRef} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => onImageFile(e.target.files?.[0])} />

      <Flex align="center" justify="space-between" gap={12} wrap style={{ padding: '8px 12px', borderBottom: BORDER }}>
        <Space size={10} wrap>
          <Link href={tiId ? `/ti/view/${tiId}` : '/'}>
            <Button size="small" icon={<ArrowLeftOutlined />}>
              Back
            </Button>
          </Link>
          <Typography.Title level={5} style={{ margin: 0 }}>
            Label designer
          </Typography.Title>
          <Select showSearch size="small" style={{ width: 200 }} placeholder="Select item code" value={itemCode ?? undefined} onChange={chooseItem} options={items.map((code) => ({ value: code, label: code }))} aria-label="Item code" />
          {template ? (
            <>
              <Tag color="blue">rows-{String(template.rowCount).padStart(2, '0')}</Tag>
              <Tag color={dirty ? 'gold' : template.isDefault ? 'orange' : 'green'}>{dirty ? 'Unsaved changes' : template.isDefault ? 'Starting layout, not saved yet' : 'Saved template'}</Tag>
            </>
          ) : null}
        </Space>
        <Space size={12} wrap>
          <Space size={4}>
            <Typography.Text type="secondary">Size (mm)</Typography.Text>
            <InputNumber size="small" min={10} max={300} value={widthMm} onChange={(v) => { setWidthMm(v ?? 100); setDirty(true) }} style={{ width: 68 }} aria-label="Label width in mm" />
            <span aria-hidden>×</span>
            <InputNumber size="small" min={10} max={300} value={heightMm} onChange={(v) => { setHeightMm(v ?? 35); setDirty(true) }} style={{ width: 68 }} aria-label="Label height in mm" />
          </Space>
          <Space size={4}>
            <Switch size="small" checked={requiresLabel} onChange={(v) => { setRequiresLabel(v); setDirty(true) }} aria-label="Requires label" />
            <Typography.Text>Label</Typography.Text>
          </Space>
          <Space size={4}>
            <Switch size="small" checked={requiresBarcode} onChange={(v) => { setRequiresBarcode(v); setDirty(true) }} aria-label="Print barcodes" />
            <Typography.Text>Barcode</Typography.Text>
          </Space>
          <Button size="small" type="primary" icon={<SaveOutlined />} loading={pending} disabled={!itemCode || (!dirty && !template?.isDefault)} onClick={save}>
            Save template
          </Button>
        </Space>
      </Flex>

      {!ready ? (
        <Flex flex={1} align="center" justify="center">
          <Empty description="Select an item code to load its label." />
        </Flex>
      ) : (
        <>
          <Flex align="center" gap={2} wrap style={{ padding: '4px 8px', borderBottom: BORDER, background: '#fafafa' }} role="toolbar" aria-label="Designer tools">
            <Segmented size="small" value={mode} onChange={(v) => (v === 'source' ? openSource() : setMode('design'))} options={[{ value: 'design', label: 'Design' }, { value: 'source', label: 'Source' }]} />
            <Divider orientation="vertical" />
            <ToolButton title="Show elements panel" icon={<PanelLeft size={16} />} active={leftOpen} onClick={() => setLeftOpen((v) => !v)} />
            <ToolButton title="Show grid" icon={<Grid3x3 size={16} />} active={showGrid} onClick={() => setShowGrid((v) => !v)} />
            <Select size="small" value={gridSize} onChange={setGridSize} style={{ width: 78 }} options={[0.5, 1, 2, 5, 10].map((g) => ({ value: g, label: `${g} mm` }))} aria-label="Grid size" />
            <ToolButton title="Snap to grid" icon={<Magnet size={16} />} active={snap} onClick={() => setSnap((v) => !v)} />
            <ToolButton title="Rulers" icon={<Ruler size={16} />} active={rulers} onClick={() => setRulers((v) => !v)} />
            <ToolButton title="Barcode quiet zones" icon={<ScanLine size={16} />} active={quietZones} onClick={() => setQuietZones((v) => !v)} />
            <Divider orientation="vertical" />
            <ToolButton title="Undo (Ctrl+Z)" icon={<UndoOutlined />} disabled={!doc.past.length} onClick={undo} />
            <ToolButton title="Redo (Ctrl+Y)" icon={<RedoOutlined />} disabled={!doc.future.length} onClick={redo} />
            <ToolButton title="Cut (Ctrl+X)" icon={<ScissorOutlined />} disabled={!selected.length} onClick={cut} />
            <ToolButton title="Copy (Ctrl+C)" icon={<CopyOutlined />} disabled={!selected.length} onClick={copy} />
            <ToolButton title="Paste (Ctrl+V)" icon={<SnippetsOutlined />} disabled={!clipboard.length} onClick={paste} />
            <ToolButton title="Delete (Del)" icon={<DeleteOutlined />} danger disabled={!selected.length} onClick={removeSelected} />
            <Divider orientation="vertical" />
            <ToolButton title="Align left" icon={<AlignStartVertical size={16} />} disabled={!selected.length} onClick={() => align('left')} />
            <ToolButton title="Align centre" icon={<AlignCenterVertical size={16} />} disabled={!selected.length} onClick={() => align('hcenter')} />
            <ToolButton title="Align right" icon={<AlignEndVertical size={16} />} disabled={!selected.length} onClick={() => align('right')} />
            <ToolButton title="Align top" icon={<AlignStartHorizontal size={16} />} disabled={!selected.length} onClick={() => align('top')} />
            <ToolButton title="Align middle" icon={<AlignCenterHorizontal size={16} />} disabled={!selected.length} onClick={() => align('vmiddle')} />
            <ToolButton title="Align bottom" icon={<AlignEndHorizontal size={16} />} disabled={!selected.length} onClick={() => align('bottom')} />
            <ToolButton title="Distribute horizontally (select 3 or more)" icon={<AlignHorizontalSpaceBetween size={16} />} disabled={selected.length < 3} onClick={() => distribute('x')} />
            <ToolButton title="Distribute vertically (select 3 or more)" icon={<AlignVerticalSpaceBetween size={16} />} disabled={selected.length < 3} onClick={() => distribute('y')} />
            <ToolButton title="Bring to front" icon={<BringToFront size={16} />} disabled={!selected.length} onClick={() => arrange(true)} />
            <ToolButton title="Send to back" icon={<SendToBack size={16} />} disabled={!selected.length} onClick={() => arrange(false)} />
            <Divider orientation="vertical" />
            <ToolButton title="Zoom out" icon={<ZoomOutOutlined />} onClick={() => stepZoom(-1)} />
            <Tooltip title="Fit to window">
              <Button size="small" type="text" onClick={fit} style={{ minWidth: 52 }}>
                {Math.round(zoom * 100)}%
              </Button>
            </Tooltip>
            <ToolButton title="Zoom in" icon={<ZoomInOutlined />} onClick={() => stepZoom(1)} />
            <Divider orientation="vertical" />
            <Segmented size="small" value={preview ? 'values' : 'fields'} onChange={(v) => setPreview(v === 'values')} options={[{ value: 'values', label: 'Data' }, { value: 'fields', label: 'Fields' }]} />
            <Flex flex={1} />
            <ToolButton title="Download PDF" icon={<DownloadOutlined />} onClick={download} />
            <ToolButton title={fullscreen ? 'Exit full screen' : 'Full screen'} icon={fullscreen ? <FullscreenExitOutlined /> : <FullscreenOutlined />} onClick={toggleFullscreen} />
            <ToolButton title="Show properties panel" icon={<PanelRight size={16} />} active={rightOpen} onClick={() => setRightOpen((v) => !v)} />
          </Flex>

          <Flex flex={1} style={{ minHeight: 0 }}>
            {leftOpen && mode === 'design' ? (
              <Flex vertical style={{ width: 224, borderRight: BORDER, minHeight: 0 }}>
                <div style={{ padding: 8 }}>
                  <Segmented size="small" block value={leftTab} onChange={(v) => setLeftTab(v as 'elements' | 'outline')} options={[{ value: 'elements', label: 'Elements' }, { value: 'outline', label: `Outline (${elements.length})` }]} />
                </div>
                <div style={{ overflow: 'auto', padding: '0 8px 8px' }}>
                  {leftTab === 'elements' ? (
                    <Flex vertical gap={12}>
                      {ELEMENT_GROUPS.map((group) => (
                        <Flex vertical gap={6} key={group.title}>
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            {group.title}
                          </Typography.Text>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                            {group.items.map((item) => (
                              <Button key={item.kind} size="small" icon={item.icon} onClick={() => addKind(item.create)} style={{ justifyContent: 'flex-start', height: 32 }}>
                                {item.label}
                              </Button>
                            ))}
                          </div>
                        </Flex>
                      ))}
                      <Typography.Text type="secondary" style={{ fontSize: 12, lineHeight: 1.5 }}>
                        Fields in curly brackets, like {'{{serial}}'}, are filled from the database when printing.
                      </Typography.Text>
                      <Button size="small" icon={<ReloadOutlined />} onClick={resetLayout}>
                        Reset to starting layout
                      </Button>
                    </Flex>
                  ) : (
                    <Flex vertical gap={2} role="listbox" aria-label="Label elements" aria-multiselectable>
                      {[...elements].reverse().map((el) => {
                        const active = selectedIds.includes(el.id)
                        return (
                          <button
                            key={el.id}
                            type="button"
                            role="option"
                            aria-selected={active}
                            onClick={(e) => select(el.id, e.shiftKey || e.metaKey || e.ctrlKey)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              padding: '5px 8px',
                              border: 0,
                              borderRadius: 6,
                              cursor: 'pointer',
                              textAlign: 'left',
                              background: active ? '#e6f4ff' : 'transparent',
                              color: active ? '#0958d9' : 'inherit',
                              fontSize: 13,
                            }}
                          >
                            <span style={{ display: 'flex', flexShrink: 0 }}>{kindInfo(el.kind).icon}</span>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{describe(el)}</span>
                          </button>
                        )
                      })}
                    </Flex>
                  )}
                </div>
              </Flex>
            ) : null}

            <div
              ref={areaRef}
              style={{ flex: 1, minWidth: 0, overflow: 'auto', background: '#eef0f3', display: 'flex' }}
              onPointerDown={(event) => {
                if (!(event.target as Element).closest('svg[role="img"]')) setSelectedIds([])
              }}
            >
              {mode === 'design' ? (
                <div style={{ margin: 'auto', padding: 48 }}>
                  <LabelCanvas
                    elements={elements}
                    widthMm={widthMm}
                    heightMm={heightMm}
                    scale={scale}
                    selectedIds={selectedIds}
                    values={values}
                    preview={preview}
                    barcodeValue={barcodeValue}
                    showBarcode={requiresBarcode}
                    grid={showGrid ? gridSize : 0}
                    snap={snap ? gridSize : 0}
                    rulers={rulers}
                    quietZones={quietZones}
                    onSelect={select}
                    onBeginChange={() => change((list) => list)}
                    onChange={(id, p) => patch(id, p, false)}
                    onCursor={setCursor}
                  />
                </div>
              ) : (
                <Flex vertical gap={8} style={{ flex: 1, padding: 16 }}>
                  <Typography.Text type="secondary">Label layout as JSON. Edit and apply to update the design.</Typography.Text>
                  <Input.TextArea value={source} onChange={(e) => setSource(e.target.value)} spellCheck={false} aria-label="Label source" style={{ flex: 1, fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12 }} />
                  <Space>
                    <Button type="primary" onClick={applySource}>
                      Apply
                    </Button>
                    <Button onClick={() => setMode('design')}>Cancel</Button>
                  </Space>
                </Flex>
              )}
            </div>

            {rightOpen && mode === 'design' ? (
              <Flex vertical style={{ width: 280, borderLeft: BORDER, minHeight: 0 }}>
                <Typography.Text strong style={{ padding: '10px 12px', borderBottom: BORDER }}>
                  Properties
                </Typography.Text>
                <div style={{ overflow: 'auto', padding: 12 }}>
                  {single ? (
                    <ElementProperties
                      element={single}
                      fallbackBarcode={barcodeValue}
                      onChange={(p) => patch(single.id, p)}
                      onReplaceImage={() => {
                        imageTarget.current = single.id
                        fileRef.current?.click()
                      }}
                    />
                  ) : selected.length > 1 ? (
                    <Typography.Text type="secondary">{selected.length} elements selected. Use the toolbar to align, arrange, copy or delete them together.</Typography.Text>
                  ) : (
                    <Flex vertical gap={10}>
                      <Typography.Text type="secondary" style={{ lineHeight: 1.5 }}>
                        Click an element to edit it. Shift-click to select several. Drag to move, drag the handles to resize, arrow keys to nudge.
                      </Typography.Text>
                      <Input size="small" value={barcodeValue} onChange={(e) => { setBarcodeValue(e.target.value); setDirty(true) }} prefix="Default barcode" aria-label="Default barcode data" />
                      {sourceNote ? <Typography.Text type="secondary">{sourceNote}</Typography.Text> : null}
                    </Flex>
                  )}
                </div>
              </Flex>
            ) : null}
          </Flex>

          <Flex align="center" gap={16} wrap style={{ padding: '4px 12px', borderTop: BORDER, background: '#fafafa', fontSize: 12, color: '#595959' }} aria-live="polite">
            <span>
              Label {widthMm} × {heightMm} mm
            </span>
            <span>{elements.length} elements</span>
            {single ? (
              <span>
                {kindInfo(single.kind).label} · X {single.x.toFixed(1)} · Y {single.y.toFixed(1)} · W {single.w.toFixed(1)} · H {single.h.toFixed(1)}
              </span>
            ) : selected.length > 1 ? (
              <span>{selected.length} selected</span>
            ) : null}
            <Flex flex={1} />
            {sourceNote ? <span>{sourceNote}</span> : null}
            <span style={{ minWidth: 130, textAlign: 'right' }}>{cursor ? `Cursor ${cursor.x.toFixed(1)}, ${cursor.y.toFixed(1)} mm` : ''}</span>
          </Flex>
        </>
      )}
    </Flex>
  )
}
