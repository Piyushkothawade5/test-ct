'use client'

import { useState, useTransition } from 'react'
import { App, Button, Card, Flex, InputNumber, Input, Popconfirm, Switch, Table, Typography } from 'antd'
import { addMaterialAction, deleteSwgAction, saveSwgAction, setMaterialActiveAction } from '@/app/actions/settings'
import type { MaterialRow, SwgRow } from '@/lib/settings/master'

type Result = { ok: true } | { ok: false; error: string }

function useRun() {
  const { message } = App.useApp()
  const [pending, start] = useTransition()
  const run = (action: () => Promise<Result>, success: string, after?: () => void) =>
    start(async () => {
      const result = await action()
      if (result.ok) {
        message.success(success)
        after?.()
      } else message.error(result.error)
    })
  return { run, pending }
}

function Materials({ materials }: { materials: MaterialRow[] }) {
  const { run, pending } = useRun()
  const [name, setName] = useState('')

  return (
    <Card title="Core materials" size="small" style={{ flex: 1, minWidth: 320 }}>
      <Flex vertical gap={12}>
        <Typography.Text type="secondary">Offered in the core material list on items. Switch a material off to hide it without losing existing items.</Typography.Text>
        <Flex gap={8}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New material name" maxLength={60} onPressEnter={() => name.trim() && run(() => addMaterialAction(name), 'Material added.', () => setName(''))} />
          <Button type="primary" loading={pending} disabled={!name.trim()} onClick={() => run(() => addMaterialAction(name), 'Material added.', () => setName(''))}>
            Add
          </Button>
        </Flex>
        <Table
          size="small"
          rowKey="id"
          pagination={false}
          dataSource={materials}
          columns={[
            { title: 'Material', dataIndex: 'name' },
            {
              title: 'Active',
              dataIndex: 'active',
              width: 90,
              render: (active: boolean, row: MaterialRow) => (
                <Switch size="small" checked={active} disabled={pending} onChange={(v) => run(() => setMaterialActiveAction(row.id, v), v ? 'Material enabled.' : 'Material hidden.')} />
              ),
            },
          ]}
        />
      </Flex>
    </Card>
  )
}

function Swg({ sizes }: { sizes: SwgRow[] }) {
  const { run, pending } = useRun()
  const [gauge, setGauge] = useState<number | null>(null)
  const [diameter, setDiameter] = useState<number | null>(null)
  const canAdd = gauge !== null && diameter !== null
  const add = () => run(() => saveSwgAction(gauge as number, diameter as number), 'Wire size saved.', () => { setGauge(null); setDiameter(null) })

  return (
    <Card title="SWG wire sizes" size="small" style={{ flex: 1, minWidth: 320 }}>
      <Flex vertical gap={12}>
        <Typography.Text type="secondary">Gauge to diameter table used for conductor sizes. Saving an existing gauge updates its diameter.</Typography.Text>
        <Flex gap={8}>
          <InputNumber value={gauge} onChange={setGauge} placeholder="Gauge" min={0} max={100} precision={0} style={{ width: 110 }} />
          <InputNumber value={diameter} onChange={setDiameter} placeholder="Diameter (mm)" min={0} max={50} step={0.001} style={{ flex: 1 }} />
          <Button type="primary" loading={pending} disabled={!canAdd} onClick={add}>
            Save
          </Button>
        </Flex>
        <Table
          size="small"
          rowKey="gauge"
          pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
          dataSource={sizes}
          columns={[
            { title: 'SWG', dataIndex: 'gauge', width: 80 },
            { title: 'Diameter (mm)', dataIndex: 'diameterMm', render: (v: string) => Number(v).toFixed(3) },
            {
              title: '',
              width: 150,
              render: (_: unknown, row: SwgRow) => (
                <Flex gap={4} justify="end">
                  <Button size="small" type="link" onClick={() => { setGauge(row.gauge); setDiameter(Number(row.diameterMm)) }}>
                    Edit
                  </Button>
                  <Popconfirm title={`Remove SWG ${row.gauge}?`} okText="Remove" okButtonProps={{ danger: true }} onConfirm={() => run(() => deleteSwgAction(row.gauge), 'Wire size removed.')}>
                    <Button size="small" type="link" danger>
                      Remove
                    </Button>
                  </Popconfirm>
                </Flex>
              ),
            },
          ]}
        />
      </Flex>
    </Card>
  )
}

export function MasterData({ materials, sizes }: { materials: MaterialRow[]; sizes: SwgRow[] }) {
  return (
    <Flex gap={16} wrap align="flex-start">
      <Materials materials={materials} />
      <Swg sizes={sizes} />
    </Flex>
  )
}
