'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from 'antd'
import { LogoutOutlined } from '@ant-design/icons'
import { authClient } from '@/lib/auth-client'

export function SignOutButton() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function handleClick() {
    setLoading(true)
    await authClient.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <Button icon={<LogoutOutlined />} onClick={handleClick} loading={loading}>
      Sign out
    </Button>
  )
}
