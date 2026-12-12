'use client'

import { useRouter } from 'next/navigation'
import { Avatar, Dropdown, Grid, Tag, theme, type MenuProps } from 'antd'
import { DownOutlined, LogoutOutlined } from '@ant-design/icons'
import { authClient } from '@/lib/auth-client'
import { roleLabels, type Role } from '@/lib/nav'

type UserMenuProps = { name: string; email: string; role: Role }

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

export function UserMenu({ name, email, role }: UserMenuProps) {
  const router = useRouter()
  const { token } = theme.useToken()
  const screens = Grid.useBreakpoint()

  const items: MenuProps['items'] = [
    {
      key: 'profile',
      disabled: true,
      style: { cursor: 'default' },
      label: (
        <div className="flex flex-col gap-1 py-1">
          <span style={{ color: token.colorText, fontWeight: 600 }}>{name}</span>
          <span style={{ color: token.colorTextSecondary }}>{email}</span>
          <span>
            <Tag color="blue" style={{ marginInlineEnd: 0 }}>
              {roleLabels[role]}
            </Tag>
          </span>
        </div>
      ),
    },
    { type: 'divider' },
    { key: 'sign-out', icon: <LogoutOutlined />, label: 'Sign out', danger: true },
  ]

  const onClick: MenuProps['onClick'] = async ({ key }) => {
    if (key !== 'sign-out') return
    await authClient.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <Dropdown menu={{ items, onClick }} trigger={['click']} placement="bottomRight">
      <button
        type="button"
        aria-label={`Account menu for ${name}`}
        className="flex cursor-pointer items-center gap-2 rounded-md border-0 bg-transparent px-2 py-1"
        style={{ color: token.colorTextLightSolid }}
      >
        <Avatar size={32} style={{ backgroundColor: token.colorWarning, fontWeight: 600 }}>
          {initials(name)}
        </Avatar>
        {screens.md && (
          <span className="flex flex-col items-start leading-tight">
            <span style={{ fontWeight: 600 }}>{name}</span>
            <span style={{ fontSize: 12, opacity: 0.7 }}>{roleLabels[role]}</span>
          </span>
        )}
        <DownOutlined style={{ fontSize: 10, opacity: 0.7 }} />
      </button>
    </Dropdown>
  )
}
