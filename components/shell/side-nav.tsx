'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Menu, type MenuProps } from 'antd'
import { findActiveLink, isGroup, type NavEntry } from '@/lib/nav'
import { NavIcon } from './nav-icon'

type SideNavProps = {
  entries: NavEntry[]
  collapsed?: boolean
  onNavigate?: () => void
}

export function SideNav({ entries, collapsed = false, onNavigate }: SideNavProps) {
  const pathname = usePathname()
  const active = findActiveLink(pathname)

  const items: MenuProps['items'] = entries.map((entry) =>
    isGroup(entry)
      ? {
          key: entry.key,
          label: entry.label,
          icon: <NavIcon name={entry.icon} />,
          children: entry.children.map((child) => ({
            key: child.key,
            icon: <NavIcon name={child.icon} />,
            label: (
              <Link href={child.href} onClick={onNavigate}>
                {child.label}
              </Link>
            ),
          })),
        }
      : {
          key: entry.key,
          icon: <NavIcon name={entry.icon} />,
          label: (
            <Link href={entry.href} onClick={onNavigate}>
              {entry.label}
            </Link>
          ),
        },
  )

  const groupKeys = entries.filter(isGroup).map((entry) => entry.key)

  return (
    <nav aria-label="Main navigation" className="h-full">
      <Menu
        mode="inline"
        items={items}
        selectedKeys={active ? [active.key] : []}
        defaultOpenKeys={collapsed ? [] : groupKeys}
        inlineCollapsed={collapsed}
        style={{ borderInlineEnd: 'none', paddingBlock: 8 }}
      />
    </nav>
  )
}
