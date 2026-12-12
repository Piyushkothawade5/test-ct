'use client'

import { useState, useTransition } from 'react'
import { App, Button, Card, Flex, Select, Typography } from 'antd'
import { setDefaultApproverAction } from '@/app/actions/settings'

type Props = { candidates: { id: string; name: string; role: string }[]; currentId: string | null }

export function ApproverSetting({ candidates, currentId }: Props) {
  const { message } = App.useApp()
  const [value, setValue] = useState<string | undefined>(currentId ?? undefined)
  const [pending, startTransition] = useTransition()

  const save = () =>
    startTransition(async () => {
      const result = await setDefaultApproverAction(value ?? '')
      if (result.ok) message.success('Default approver saved.')
      else message.error(result.error)
    })

  return (
    <Card title="Default approver" size="small" style={{ maxWidth: 560 }}>
      <Flex vertical gap={12}>
        <Typography.Text type="secondary">Recorded as the approver on every TI when a checker checks it. Checkers cannot check TIs until one is set.</Typography.Text>
        <Select
          value={value}
          onChange={setValue}
          placeholder="Select a checker or administrator"
          options={candidates.map((c) => ({ value: c.id, label: `${c.name} (${c.role})` }))}
          notFoundContent="No active checkers or administrators. Add one under Users."
        />
        <Flex justify="end">
          <Button type="primary" onClick={save} loading={pending} disabled={!value || value === currentId}>
            Save
          </Button>
        </Flex>
      </Flex>
    </Card>
  )
}
