'use client'

import { Tabs } from 'antd'
import type { ReactNode } from 'react'

export function SettingsTabs({ general, master, ctRules }: { general: ReactNode; master: ReactNode; ctRules: ReactNode }) {
  return (
    <Tabs
      defaultActiveKey="general"
      items={[
        { key: 'general', label: 'General', children: general },
        { key: 'master', label: 'Master data', children: master },
        { key: 'ct', label: 'CT type rules', children: ctRules },
      ]}
    />
  )
}
