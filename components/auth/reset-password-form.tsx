'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Alert, Button, Form, Input, Typography } from 'antd'
import { LockOutlined } from '@ant-design/icons'
import { authClient } from '@/lib/auth-client'

type ResetValues = { password: string; confirm: string }

export function ResetPasswordForm({ token }: { token?: string }) {
  const router = useRouter()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!token) {
    return (
      <div className="flex flex-col gap-6">
        <Alert
          type="error"
          showIcon
          message="This reset link is invalid or has expired."
          description="Request a new link to reset your password."
        />
        <Link href="/forgot-password" className="text-sm font-medium text-brand hover:underline">
          Request a new link
        </Link>
      </div>
    )
  }

  async function handleFinish(values: ResetValues) {
    setSubmitting(true)
    setError(null)
    const { error: resetError } = await authClient.resetPassword({
      newPassword: values.password,
      token,
    })
    if (resetError) {
      setSubmitting(false)
      setError('This reset link is invalid or has expired. Request a new one.')
      return
    }
    router.push('/login?reset=done')
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Typography.Title level={3} style={{ margin: 0 }}>
          Choose a new password
        </Typography.Title>
        <Typography.Text type="secondary">Use at least 8 characters.</Typography.Text>
      </div>
      {error && <Alert type="error" showIcon message={error} role="alert" />}
      <Form<ResetValues> layout="vertical" requiredMark={false} onFinish={handleFinish} disabled={submitting}>
        <Form.Item
          label="New password"
          name="password"
          rules={[
            { required: true, message: 'Enter a new password.' },
            { min: 8, message: 'Use at least 8 characters.' },
          ]}
        >
          <Input.Password size="large" prefix={<LockOutlined aria-hidden />} autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          label="Confirm password"
          name="confirm"
          dependencies={['password']}
          rules={[
            { required: true, message: 'Confirm your new password.' },
            ({ getFieldValue }) => ({
              validator(_, value) {
                return !value || getFieldValue('password') === value
                  ? Promise.resolve()
                  : Promise.reject(new Error('Passwords do not match.'))
              },
            }),
          ]}
        >
          <Input.Password size="large" prefix={<LockOutlined aria-hidden />} autoComplete="new-password" />
        </Form.Item>
        <Button type="primary" htmlType="submit" size="large" block loading={submitting}>
          Update password
        </Button>
      </Form>
    </div>
  )
}
