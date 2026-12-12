'use client'

import { useRouter } from 'next/navigation'
import { Avatar, Dropdown, Tag, theme, type MenuProps } from 'antd'
import { LogoutOutlined, UserOutlined } from '@ant-design/icons'
import { authClient } from '@/lib/auth-client'
import { roleLabels, type Role } from '@/lib/nav'

type UserMenuProps = { name: string; email: string; role: Role }

export function UserMenu({ name, email, role }: UserMenuProps) {
  const router = useRouter()
  const { token } = theme.useToken()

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
        className="flex cursor-pointer items-center rounded-full border-0 bg-transparent p-1"
      >
        <Avatar
          size={32}
          icon={<UserOutlined />}
          style={{ backgroundColor: 'rgba(255, 255, 255, 0.12)', color: token.colorTextLightSolid }}
        />
      </button>
    </Dropdown>
  )
}
