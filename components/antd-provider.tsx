'use client'

import { useSyncExternalStore } from 'react'
import { AntdRegistry } from '@ant-design/nextjs-registry'
import { App, ConfigProvider, theme as antdTheme } from 'antd'
import { theme } from '@/lib/brand'

const subscribeToColorScheme = (onChange: () => void) => {
  const query = window.matchMedia('(prefers-color-scheme: dark)')
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

const getColorSchemeSnapshot = () => window.matchMedia('(prefers-color-scheme: dark)').matches
const getServerColorSchemeSnapshot = () => false

export function AntdProvider({ children }: { children: React.ReactNode }) {
  const isDark = useSyncExternalStore(
    subscribeToColorScheme,
    getColorSchemeSnapshot,
    getServerColorSchemeSnapshot,
  )
  const palette = isDark
    ? { ...theme, ink: '#ffffffd9', muted: '#ffffffa6', surface: '#000000', paper: '#141414' }
    : theme

  return (
    <AntdRegistry>
      <ConfigProvider
        theme={{
          algorithm: isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
          token: {
            colorPrimary: isDark ? '#597ef7' : theme.primary,
            colorLink: isDark ? '#85a5ff' : theme.primary,
            colorText: palette.ink,
            colorTextSecondary: palette.muted,
            colorBgLayout: palette.surface,
            colorBgContainer: palette.paper,
            colorBorder: isDark ? '#424242' : '#d9d9d9',
            colorSplit: isDark ? 'rgba(253, 253, 253, 0.12)' : 'rgba(5, 5, 5, 0.06)',
            borderRadius: 6,
            fontFamily: 'var(--font-plex-sans), system-ui, sans-serif',
            fontSize: 14,
          },
          components: {
            Button: { controlHeightLG: 44, fontWeight: 600 },
            Input: { controlHeightLG: 44 },
            Layout: {
              headerBg: '#FFFFFF',
              headerColor: '#141414',
              headerHeight: 64,
              headerPadding: '0 16px',
              siderBg: palette.paper,
              bodyBg: palette.surface,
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
