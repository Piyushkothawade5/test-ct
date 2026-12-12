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
            colorWarning: theme.accent,
            colorBgLayout: theme.surface,
            colorBgContainer: theme.paper,
            borderRadius: 6,
            fontFamily: 'var(--font-plex-sans), system-ui, sans-serif',
            fontSize: 14,
          },
          components: {
            Button: { controlHeightLG: 44, fontWeight: 600 },
            Input: { controlHeightLG: 44 },
            Layout: {
              headerBg: theme.primary,
              headerHeight: 64,
              headerPadding: '0 16px',
              siderBg: theme.paper,
              bodyBg: theme.surface,
            },
            Menu: {
              itemMarginInline: 8,
              itemBorderRadius: 6,
              subMenuItemBg: 'transparent',
            },
          },
        }}
      >
        <App>{children}</App>
      </ConfigProvider>
    </AntdRegistry>
  )
}
