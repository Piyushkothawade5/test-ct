'use client'

import { AntdRegistry } from '@ant-design/nextjs-registry'
import { App, ConfigProvider } from 'antd'
import { theme } from '@/lib/brand'

export function AntdProvider({ children }: { children: React.ReactNode }) {
  return (
    <AntdRegistry>
      <ConfigProvider
        theme={{
          token: {
            colorPrimary: theme.primary,
            colorLink: theme.primary,
            colorText: theme.ink,
            colorTextSecondary: theme.muted,
            colorBgLayout: theme.surface,
            borderRadius: 6,
            fontFamily: 'var(--font-plex-sans), system-ui, sans-serif',
            fontSize: 14,
          },
          components: {
            Button: { controlHeightLG: 44, fontWeight: 600 },
            Input: { controlHeightLG: 44 },
          },
        }}
      >
        <App>{children}</App>
      </ConfigProvider>
    </AntdRegistry>
  )
}
