'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { App, Button, Checkbox, Empty, Input, Popover, Tag, Tooltip, theme } from 'antd'
import {
  CheckCircleFilled,
  ExclamationCircleFilled,
  FilterFilled,
  FilterOutlined,
  LoadingOutlined,
  LockOutlined,
  RedoOutlined,
  UndoOutlined,
} from '@ant-design/icons'
import { updateCellAction } from '@/app/actions/work-orders'
import { TRACEABILITY_FIELDS, type CellField, type WorkOrderRow } from '@/lib/work-orders/types'

type Column = {
  key: string
  title: string
  width: number
  field?: CellField
  type?: 'text' | 'number' | 'date'
  value: (row: WorkOrderRow) => string
}

const columns: Column[] = [
  { key: 'tiNumber', title: 'TI Number', width: 140, value: (r) => r.tiNumber },
  { key: 'woNumber', title: 'Work Order', width: 150, field: 'woNumber', value: (r) => r.woNumber },
  { key: 'customer', title: 'Customer', width: 200, field: 'customer', value: (r) => r.customer },
  { key: 'poNumber', title: 'PO Number', width: 150, field: 'poNumber', value: (r) => r.poNumber ?? '' },
  { key: 'poDate', title: 'PO Date', width: 130, field: 'poDate', type: 'date', value: (r) => r.poDate ?? '' },
  { key: 'poItemNumber', title: 'PO Item', width: 110, field: 'poItemNumber', value: (r) => r.poItemNumber ?? '' },
  { key: 'itemCode', title: 'Item Code', width: 150, value: (r) => r.itemCode },
  { key: 'customerPartCode', title: 'Customer Part Code', width: 170, value: (r) => r.customerPartCode ?? '' },
  { key: 'quantity', title: 'Qty', width: 90, field: 'quantity', type: 'number', value: (r) => String(r.quantity) },
  { key: 'specification', title: 'Specification', width: 360, value: (r) => r.specification },
  { key: 'specificationNote', title: 'Specification Note', width: 220, field: 'specificationNote', value: (r) => r.specificationNote ?? '' },
  { key: 'serialLabel', title: 'Serial Range', width: 220, value: (r) => r.serialLabel ?? '' },
  { key: 'serialStart', title: 'Serial Start', width: 120, field: 'serialStart', type: 'number', value: (r) => (r.serialStart == null ? '' : String(r.serialStart)) },
]

const BLANK = '(Blank)'
const cellKey = (id: number, key: string) => `${id}:${key}`
const display = (col: Column, row: WorkOrderRow) => col.value(row) || BLANK

type Status = { state: 'saving' | 'saved' | 'error'; message?: string }
type HistoryEntry = { id: number; field: CellField; before: string; after: string }

function FilterMenu({
  options,
  selected,
  onChange,
}: {
  options: string[]
  selected: string[] | undefined
  onChange: (next: string[] | undefined) => void
}) {
  const [search, setSearch] = useState('')
  const visible = options.filter((o) => o.toLowerCase().includes(search.toLowerCase()))
  const current = new Set(selected ?? options)
  const commit = (next: Set<string>) => onChange(next.size === options.length ? undefined : [...next])

  return (
    <div className="flex w-60 flex-col gap-2">
      <Input.Search size="small" allowClear placeholder="Search values" value={search} onChange={(e) => setSearch(e.target.value)} />
      <Checkbox
        checked={visible.length > 0 && visible.every((o) => current.has(o))}
        indeterminate={visible.some((o) => current.has(o)) && !visible.every((o) => current.has(o))}
        onChange={(e) => {
          const next = new Set(current)
          visible.forEach((o) => (e.target.checked ? next.add(o) : next.delete(o)))
          commit(next)
        }}
      >
        (Select all)
      </Checkbox>
      <div className="flex max-h-56 flex-col gap-1 overflow-auto">
        {visible.map((o) => (
          <Checkbox
            key={o}
            checked={current.has(o)}
            onChange={(e) => {
              const next = new Set(current)
              if (e.target.checked) next.add(o)
              else next.delete(o)
              commit(next)
            }}
          >
            <span className="break-all">{o}</span>
          </Checkbox>
        ))}
        {visible.length === 0 && <span className="text-steel">No matching values</span>}
      </div>
    </div>
  )
}

export function WorkOrderGrid({ initialRows, canEdit }: { initialRows: WorkOrderRow[]; canEdit: boolean }) {
  const { token } = theme.useToken()
  const { message } = App.useApp()
  const [rows, setRows] = useState(initialRows)
  const [filters, setFilters] = useState<Record<string, string[]>>({})
  const [active, setActive] = useState({ r: 0, c: 1 })
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [status, setStatus] = useState<Record<string, Status>>({})
  const [historyVersion, setHistoryVersion] = useState(0)
  const [announce, setAnnounce] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const rowsRef = useRef(rows)
  const undoStack = useRef<HistoryEntry[]>([])
  const redoStack = useRef<HistoryEntry[]>([])
  rowsRef.current = rows

  useEffect(() => {
    const undo = undoStack.current
    const redo = redoStack.current
    return () => {
      undo.length = 0
      redo.length = 0
    }
  }, [])

  const visibleRows = useMemo(
    () => rows.filter((row) => columns.every((col) => !filters[col.key] || filters[col.key].includes(display(col, row)))),
    [rows, filters],
  )
  const options = useMemo(() => {
    const result: Record<string, string[]> = {}
    for (const col of columns) result[col.key] = [...new Set(rows.map((r) => display(col, r)))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    return result
  }, [rows])

  const isEditable = (row: WorkOrderRow, col: Column) =>
    canEdit && Boolean(col.field) && (!row.tiChecked || TRACEABILITY_FIELDS.includes(col.field as CellField))

  const flash = (key: string, next: Status | null) =>
    setStatus((prev) => {
      const copy = { ...prev }
      if (next) copy[key] = next
      else delete copy[key]
      return copy
    })

  const persist = useCallback(
    async (id: number, field: CellField, value: string): Promise<boolean> => {
      const col = columns.find((c) => c.field === field)!
      const row = rowsRef.current.find((r) => r.id === id)
      if (!row) return false
      const before = col.value(row)
      if (before === value) return true

      const key = cellKey(id, col.key)
      flash(key, { state: 'saving' })
      const payload = col.type === 'number' ? (value === '' ? null : Number(value)) : value
      const result = await updateCellAction(id, field, payload)
      if (result.ok) {
        setRows((prev) => prev.map((r) => (r.id === id ? result.data : r)))
        flash(key, { state: 'saved' })
        setAnnounce(`Saved ${col.title}`)
        setTimeout(() => flash(key, null), 1500)
        return true
      }
      flash(key, { state: 'error', message: result.fieldErrors?.[field] ?? result.error })
      setAnnounce(`Could not save ${col.title}: ${result.error}`)
      message.error(result.error)
      return false
    },
    [message],
  )

  const focusGrid = () => containerRef.current?.focus({ preventScroll: true })

  const move = useCallback(
    (dr: number, dc: number) =>
      setActive((a) => ({
        r: Math.max(0, Math.min(visibleRows.length - 1, a.r + dr)),
        c: Math.max(0, Math.min(columns.length - 1, a.c + dc)),
      })),
    [visibleRows.length],
  )

  useEffect(() => {
    containerRef.current
      ?.querySelector(`[data-cell="${active.r}:${active.c}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active])

  useEffect(() => {
    setActive((a) => (a.r >= visibleRows.length ? { ...a, r: Math.max(0, visibleRows.length - 1) } : a))
  }, [visibleRows.length])

  const startEdit = (r: number, c: number) => {
    const row = visibleRows[r]
    const col = columns[c]
    if (!row || !isEditable(row, col)) return
    setEditing(cellKey(row.id, col.key))
    setDraft(col.value(row))
  }

  const commitEdit = async (dr: number, dc: number) => {
    const row = visibleRows[active.r]
    const col = columns[active.c]
    if (!row || !col.field || editing !== cellKey(row.id, col.key)) return
    const before = col.value(row)
    const after = draft.trim()
    setEditing(null)
    move(dr, dc)
    focusGrid()
    if (before === after) return
    if (await persist(row.id, col.field, after)) {
      undoStack.current.push({ id: row.id, field: col.field, before, after })
      redoStack.current = []
      setHistoryVersion((v) => v + 1)
    }
  }

  const cancelEdit = () => {
    setEditing(null)
    focusGrid()
  }

  const undo = async () => {
    const entry = undoStack.current.pop()
    if (!entry) return
    if (await persist(entry.id, entry.field, entry.before)) redoStack.current.push(entry)
    else undoStack.current.push(entry)
    setHistoryVersion((v) => v + 1)
  }
  const redo = async () => {
    const entry = redoStack.current.pop()
    if (!entry) return
    if (await persist(entry.id, entry.field, entry.after)) undoStack.current.push(entry)
    else redoStack.current.push(entry)
    setHistoryVersion((v) => v + 1)
  }

  const onGridKeyDown = (e: React.KeyboardEvent) => {
    if (editing) return
    const mod = e.ctrlKey || e.metaKey
    const key = e.key.toLowerCase()
    if (mod && key === 'z') {
      e.preventDefault()
      void (e.shiftKey ? redo() : undo())
      return
    }
    if (mod && key === 'y') {
      e.preventDefault()
      void redo()
      return
    }
    if (mod || e.altKey) return

    const handled = () => e.preventDefault()
    switch (e.key) {
      case 'ArrowDown': handled(); move(1, 0); break
      case 'ArrowUp': handled(); move(-1, 0); break
      case 'ArrowLeft': handled(); move(0, -1); break
      case 'ArrowRight': handled(); move(0, 1); break
      case 'Tab': {
        const last = columns.length - 1
        const forward = !e.shiftKey
        const atEdge = forward ? active.c === last : active.c === 0
        if (atEdge && (forward ? active.r === visibleRows.length - 1 : active.r === 0)) return
        handled()
        if (atEdge) setActive({ r: active.r + (forward ? 1 : -1), c: forward ? 0 : last })
        else move(0, forward ? 1 : -1)
        break
      }
      case 'Enter': handled(); move(e.shiftKey ? -1 : 1, 0); break
      case 'Home': handled(); setActive((a) => ({ ...a, c: 0 })); break
      case 'End': handled(); setActive((a) => ({ ...a, c: columns.length - 1 })); break
      case 'F2': handled(); startEdit(active.r, active.c); break
      default: break
    }
  }

  const activeFilters = Object.entries(filters)
  const canUndo = undoStack.current.length > 0
  const canRedo = redoStack.current.length > 0
  void historyVersion

  const border = `1px solid ${token.colorBorderSecondary}`
  const totalWidth = columns.reduce((sum, c) => sum + c.width, 0) + 90

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium" aria-live="polite">
            Showing {visibleRows.length} of {rows.length} records
          </span>
          {activeFilters.map(([key, values]) => (
            <Tag
              key={key}
              closable
              color="blue"
              onClose={() =>
                setFilters((f) => {
                  const next = { ...f }
                  delete next[key]
                  return next
                })
              }
            >
              {columns.find((c) => c.key === key)?.title}: {values.slice(0, 2).join(', ')}
              {values.length > 2 ? ` +${values.length - 2}` : ''}
            </Tag>
          ))}
          {activeFilters.length > 0 && (
            <Button type="link" size="small" onClick={() => setFilters({})}>
              Clear all filters
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-steel" role="status" aria-live="polite">
            {announce}
          </span>
          <Tooltip title="Undo (Ctrl/Cmd+Z)">
            <Button icon={<UndoOutlined />} disabled={!canUndo} onClick={() => void undo()} aria-label="Undo" />
          </Tooltip>
          <Tooltip title="Redo (Ctrl+Y)">
            <Button icon={<RedoOutlined />} disabled={!canRedo} onClick={() => void redo()} aria-label="Redo" />
          </Tooltip>
        </div>
      </div>

      <div
        ref={containerRef}
        tabIndex={0}
        role="grid"
        aria-label="Work Orders"
        aria-rowcount={visibleRows.length + 1}
        aria-colcount={columns.length + 1}
        onKeyDown={onGridKeyDown}
        className="overflow-auto rounded-md outline-none focus-visible:ring-2"
        style={{ border, height: 'calc(100vh - 250px)', minHeight: 320, background: token.colorBgContainer }}
      >
        <div style={{ width: totalWidth, minWidth: '100%' }}>
          <div role="row" className="sticky top-0 z-10 flex" style={{ background: token.colorFillAlter, borderBottom: border }}>
            {columns.map((col) => {
              const isFiltered = Boolean(filters[col.key])
              return (
                <div
                  key={col.key}
                  role="columnheader"
                  className="flex shrink-0 items-center justify-between gap-1 px-2 py-2 font-medium"
                  style={{ width: col.width, borderRight: border }}
                >
                  <span className="truncate">{col.title}</span>
                  <Popover
                    trigger="click"
                    placement="bottomRight"
                    arrow={false}
                    content={
                      <FilterMenu
                        options={options[col.key]}
                        selected={filters[col.key]}
                        onChange={(next) =>
                          setFilters((f) => {
                            const copy = { ...f }
                            if (next) copy[col.key] = next
                            else delete copy[col.key]
                            return copy
                          })
                        }
                      />
                    }
                  >
                    <Button
                      type="text"
                      size="small"
                      aria-label={`Filter ${col.title}`}
                      icon={isFiltered ? <FilterFilled style={{ color: token.colorPrimary }} /> : <FilterOutlined />}
                    />
                  </Popover>
                </div>
              )
            })}
            <div role="columnheader" className="shrink-0 px-2 py-2 font-medium" style={{ width: 90 }}>
              Action
            </div>
          </div>

          {visibleRows.length === 0 ? (
            <div className="py-16">
              <Empty description={rows.length === 0 ? 'No Work Orders yet' : 'No Work Orders match the filters'} />
            </div>
          ) : (
            visibleRows.map((row, r) => (
              <div key={row.id} role="row" aria-rowindex={r + 2} className="flex" style={{ borderBottom: border }}>
                {columns.map((col, c) => {
                  const key = cellKey(row.id, col.key)
                  const isActive = active.r === r && active.c === c
                  const isEditing = editing === key
                  const editable = isEditable(row, col)
                  const st = status[key]
                  const text = col.value(row)
                  return (
                    <div
                      key={col.key}
                      role="gridcell"
                      aria-selected={isActive}
                      aria-readonly={!editable}
                      data-cell={`${r}:${c}`}
                      onClick={() => {
                        setActive({ r, c })
                        if (!isEditing) focusGrid()
                      }}
                      onDoubleClick={() => startEdit(r, c)}
                      className="relative flex shrink-0 items-center gap-1 px-2"
                      style={{
                        width: col.width,
                        height: 38,
                        borderRight: border,
                        outline: isActive ? `2px solid ${token.colorPrimary}` : undefined,
                        outlineOffset: -2,
                        background: st?.state === 'error' ? token.colorErrorBg : !editable ? token.colorFillQuaternary : undefined,
                        color: editable ? undefined : token.colorTextSecondary,
                      }}
                    >
                      {isEditing ? (
                        <Input
                          autoFocus
                          size="small"
                          type={col.type === 'number' ? 'number' : col.type === 'date' ? 'date' : 'text'}
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          onBlur={() => editing === key && void commitEdit(0, 0)}
                          onKeyDown={(e) => {
                            if (e.nativeEvent.isComposing || e.keyCode === 229) return
                            e.stopPropagation()
                            if (e.key === 'Enter') { e.preventDefault(); void commitEdit(e.shiftKey ? -1 : 1, 0) }
                            else if (e.key === 'Tab') { e.preventDefault(); void commitEdit(0, e.shiftKey ? -1 : 1) }
                            else if (e.key === 'Escape') { e.preventDefault(); cancelEdit() }
                          }}
                        />
                      ) : (
                        <>
                          {text && (col.key === 'woNumber' || (col.key === 'tiNumber' && row.tiId != null)) ? (
                            <Link
                              href={col.key === 'woNumber' ? `/work-orders?id=${row.id}` : `/ti/view/${row.tiId}?from=register`}
                              className="truncate"
                              title={text}
                              tabIndex={-1}
                              onClick={(e) => e.stopPropagation()}
                              onDoubleClick={(e) => e.stopPropagation()}
                            >
                              {text}
                            </Link>
                          ) : (
                            <span className="truncate" title={text}>
                              {text}
                            </span>
                          )}
                          {col.key === 'tiNumber' && row.tiChecked && (
                            <Tooltip title="TI checked: order fields are read-only">
                              <LockOutlined style={{ color: token.colorWarning }} />
                            </Tooltip>
                          )}
                        </>
                      )}
                      {st?.state === 'saving' && <LoadingOutlined className="ml-auto" aria-label="Saving" />}
                      {st?.state === 'saved' && <CheckCircleFilled className="ml-auto" style={{ color: token.colorSuccess }} aria-label="Saved" />}
                      {st?.state === 'error' && (
                        <Tooltip title={st.message}>
                          <ExclamationCircleFilled className="ml-auto" style={{ color: token.colorError }} aria-label={`Error: ${st.message}`} />
                        </Tooltip>
                      )}
                    </div>
                  )
                })}
                <div role="gridcell" className="flex shrink-0 items-center px-2" style={{ width: 90 }}>
                  <Link href={`/work-orders?id=${row.id}`} tabIndex={-1}>
                    <Button type="link" size="small" tabIndex={-1}>
                      Open
                    </Button>
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
      <span className="text-steel">
        Click to select. Double-click or press F2 to edit. Enter and Shift+Enter move down and up; Tab and Shift+Tab move across; Esc cancels an edit.
      </span>
    </div>
  )
}
