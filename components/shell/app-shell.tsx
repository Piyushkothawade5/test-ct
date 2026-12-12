'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Button, Drawer, Grid, Layout, theme } from 'antd'
import { MenuFoldOutlined, MenuOutlined, MenuUnfoldOutlined } from '@ant-design/icons'
import { brand } from '@/lib/brand'
import type { NavEntry, Role } from '@/lib/nav'
import { SideNav } from './side-nav'
import { NotificationBell } from './notification-bell'
import { UserMenu } from './user-menu'

export const HEADER_HEIGHT = 64
export const SIDER_WIDTH = 272
export const SIDER_COLLAPSED_WIDTH = 80
export const SIDER_COOKIE = 'ctti-sider-collapsed'

type AppShellProps = {
  user: { name: string; email: string; role: Role }
  nav: NavEntry[]
  initialCollapsed: boolean
  children: React.ReactNode
}

export function AppShell({ user, nav, initialCollapsed, children }: AppShellProps) {
  const { token } = theme.useToken()
  const screens = Grid.useBreakpoint()
  const isMobile = screens.lg === false
  const [collapsed, setCollapsed] = useState(initialCollapsed)
  const [drawerOpen, setDrawerOpen] = useState(false)

  function toggleSider() {
    if (isMobile) {
      setDrawerOpen(true)
      return
    }
    const next = !collapsed
    setCollapsed(next)
    document.cookie = `${SIDER_COOKIE}=${next ? '1' : '0'}; path=/; max-age=31536000; samesite=lax`
  }

  const toggleIcon = isMobile ? <MenuOutlined /> : collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />

  return (
    <Layout style={{ minHeight: '100dvh' }}>
      <Layout.Header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          height: HEADER_HEIGHT,
          paddingInline: 16,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          color: token.colorTextLightSolid,
          borderBlockEnd: '1px solid rgba(255, 255, 255, 0.08)',
        }}
      >
        <Button
          type="text"
          onClick={toggleSider}
          aria-label={isMobile ? 'Open navigation' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={isMobile ? drawerOpen : !collapsed}
          icon={toggleIcon}
          style={{ color: token.colorTextLightSolid, fontSize: 16 }}
        />
        <Link href="/" className="flex items-center gap-3" style={{ color: token.colorTextLightSolid }}>
          <Image
            src={brand.logo}
            alt="Shubhada Polymers company logo"
            width={101}
            height={32}
            unoptimized
            priority
            className="h-8 w-auto object-contain"
          />
          <span className="flex flex-col leading-tight">
            <span style={{ fontWeight: 600, fontSize: 15 }}>{brand.productShort}</span>
            {screens.sm && (
              <span style={{ fontSize: 12, opacity: 0.7 }}>{brand.companyShort}</span>
            )}
          </span>
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <NotificationBell />
          <UserMenu {...user} />
        </div>
      </Layout.Header>

      <Layout hasSider={!isMobile}>
        {!isMobile && (
          <Layout.Sider
            width={SIDER_WIDTH}
            collapsedWidth={SIDER_COLLAPSED_WIDTH}
            collapsed={collapsed}
            trigger={null}
            collapsible
            theme="light"
            style={{
              position: 'sticky',
              top: HEADER_HEIGHT,
              height: `calc(100dvh - ${HEADER_HEIGHT}px)`,
              overflowY: 'auto',
              borderInlineEnd: `1px solid ${token.colorSplit}`,
            }}
          >
            <SideNav entries={nav} collapsed={collapsed} />
          </Layout.Sider>
        )}

        <Layout.Content style={{ padding: isMobile ? 16 : 24, minWidth: 0 }}>
          <main>{children}</main>
        </Layout.Content>
      </Layout>

      {isMobile && (
        <Drawer
          placement="left"
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          size={SIDER_WIDTH}
          title={brand.productShort}
          styles={{ body: { padding: 0 } }}
        >
          <SideNav entries={nav} onNavigate={() => setDrawerOpen(false)} />
        </Drawer>
      )}
    </Layout>
  )
}
