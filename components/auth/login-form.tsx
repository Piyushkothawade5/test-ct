'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Alert, Button, Checkbox, Form, Input, Typography } from 'antd'
import { LockOutlined, MailOutlined } from '@ant-design/icons'
import { authClient } from '@/lib/auth-client'

type LoginValues = {
  email: string
  password: string
  remember: boolean
}

export function LoginForm({ resetDone }: { resetDone?: boolean }) {
  const router = useRouter()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleFinish(values: LoginValues) {
    setSubmitting(true)
    setError(null)
    const { error: signInError } = await authClient.signIn.email({
      email: values.email.trim().toLowerCase(),
      password: values.password,
      rememberMe: values.remember,
    })
    if (signInError) {
      setSubmitting(false)
      setError(
        signInError.message === 'ACCOUNT_INACTIVE'
          ? 'Your account is inactive. Contact your administrator.'
          : 'Incorrect email or password.',
      )
      return
    }
    router.push('/')
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Typography.Title level={3} style={{ margin: 0 }}>
          Sign in
        </Typography.Title>
        <Typography.Text type="secondary">Use the email and password issued to you.</Typography.Text>
      </div>

      {resetDone && !error && (
        <Alert type="success" showIcon message="Password updated. Sign in with your new password." />
      )}
      {error && <Alert type="error" showIcon message={error} role="alert" />}

      <Form<LoginValues>
        layout="vertical"
        requiredMark={false}
        initialValues={{ remember: true }}
        onFinish={handleFinish}
        disabled={submitting}
      >
        <Form.Item
          label="Email"
          name="email"
          rules={[
            { required: true, message: 'Enter your email.' },
            { type: 'email', message: 'Enter a valid email address.' },
          ]}
        >
          <Input
            size="large"
            prefix={<MailOutlined aria-hidden />}
            autoComplete="email"
            placeholder="name@company.com"
          />
        </Form.Item>
        <Form.Item
          label="Password"
          name="password"
          rules={[{ required: true, message: 'Enter your password.' }]}
        >
          <Input.Password
            size="large"
            prefix={<LockOutlined aria-hidden />}
            autoComplete="current-password"
            placeholder="Password"
          />
        </Form.Item>
        <div className="mb-6 flex items-center justify-between">
          <Form.Item name="remember" valuePropName="checked" noStyle>
            <Checkbox>Remember me</Checkbox>
          </Form.Item>
          <Link href="/forgot-password" className="text-sm font-medium text-brand hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="primary" htmlType="submit" size="large" block loading={submitting}>
          Sign in
        </Button>
      </Form>
    </div>
  )
}
