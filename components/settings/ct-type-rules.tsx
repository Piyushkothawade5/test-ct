'use client'

import { useMemo, useState, useTransition } from 'react'
import { Alert, App, Button, Card, Flex, Input, InputNumber, Tag, Typography } from 'antd'
import { saveCtRulesAction } from '@/app/actions/settings'
import type { CtRules, CtTypeUsage } from '@/lib/settings/master'

type Row = { key: number; type: string; code: string }

const pad = (n: number, width: number) => String(n).padStart(width, '0')
const now = new Date()
const yymmNow = pad(now.getFullYear() % 100, 2) + pad(now.getMonth() + 1, 2)

export function CtTypeRules({ rules, usage }: { rules: CtRules; usage: CtTypeUsage[] }) {
  const { message } = App.useApp()
  const [pending, start] = useTransition()
  const [nextKey, setNextKey] = useState(Object.keys(rules.ctTypeCodes).length)
  const [rows, setRows] = useState<Row[]>(() => Object.entries(rules.ctTypeCodes).map(([type, code], key) => ({ key, type, code })))
  const [pattern, setPattern] = useState(rules.pattern)
  const [padding, setPadding] = useState<number>(rules.sequencePadding)

  const configured = useMemo(() => new Set(rows.map((r) => r.type.trim())), [rows])
  const missing = usage.filter((u) => !configured.has(u.ctType))

  const update = (key: number, patch: Partial<Row>) => setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const add = (type = '') => {
    setRows((prev) => [...prev, { key: nextKey, type, code: '' }])
    setNextKey((k) => k + 1)
  }

  const example = (code: string) => pattern.replace('{yymm}', yymmNow).replace('{code}', code || 'XX').replace('{yy}', '26').replace('{seq}', pad(1, padding || 1))

  const save = () =>
    start(async () => {
      const ctTypeCodes: Record<string, string> = {}
      for (const r of rows) {
        if (!r.type.trim() && !r.code.trim()) continue
        ctTypeCodes[r.type.trim()] = r.code
      }
      const result = await saveCtRulesAction({ pattern, sequencePadding: padding, ctTypeCodes })
      if (result.ok) message.success('CT type rules saved.')
      else message.error(result.error)
    })

  return (
    <Flex vertical gap={16} style={{ maxWidth: 760 }}>
      <Card title="Serial number format" size="small">
        <Flex vertical gap={12}>
          <Typography.Text type="secondary">
            Tokens: <code>{'{yymm}'}</code> year and month, <code>{'{code}'}</code> CT type abbreviation, <code>{'{seq}'}</code> running number (restarts each month). Changes apply to new Work Orders; existing serial ranges are not renumbered.
          </Typography.Text>
          <Flex gap={12} wrap>
            <Flex vertical gap={4} style={{ flex: 1, minWidth: 220 }}>
              <Typography.Text type="secondary">Pattern</Typography.Text>
              <Input value={pattern} onChange={(e) => setPattern(e.target.value)} />
            </Flex>
            <Flex vertical gap={4}>
              <Typography.Text type="secondary">Sequence digits</Typography.Text>
              <InputNumber value={padding} onChange={(v) => setPadding(v ?? 5)} min={1} max={10} precision={0} />
            </Flex>
          </Flex>
        </Flex>
      </Card>

      <Card title="CT type codes" size="small">
        <Flex vertical gap={12}>
          <Typography.Text type="secondary">Each CT type gets its own serial series. A Work Order cannot be saved for an item whose CT type has no code.</Typography.Text>
          {missing.length > 0 && (
            <Alert
              type="warning"
              showIcon
              title="Some CT types used by items have no code"
              description={
                <Flex gap={6} wrap>
                  {missing.map((m) => (
                    <Tag key={m.ctType} style={{ cursor: 'pointer' }} onClick={() => add(m.ctType)}>
                      {m.ctType} ({m.items} {m.items === 1 ? 'item' : 'items'}) + add
                    </Tag>
                  ))}
                </Flex>
              }
            />
          )}
          {rows.map((r) => (
            <Flex key={r.key} gap={8} align="center">
              <Input style={{ flex: 1 }} value={r.type} onChange={(e) => update(r.key, { type: e.target.value })} placeholder="CT type, e.g. Measuring" maxLength={60} />
              <Input style={{ width: 100 }} value={r.code} onChange={(e) => update(r.key, { code: e.target.value.toUpperCase() })} placeholder="Code" maxLength={6} />
              <Typography.Text type="secondary" style={{ width: 130 }}>{example(r.code)}</Typography.Text>
              <Button danger type="text" onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))}>
                Remove
              </Button>
            </Flex>
          ))}
          <Flex justify="space-between">
            <Button onClick={() => add()}>Add CT type</Button>
            <Button type="primary" onClick={save} loading={pending}>
              Save rules
            </Button>
          </Flex>
        </Flex>
      </Card>
    </Flex>
  )
}
