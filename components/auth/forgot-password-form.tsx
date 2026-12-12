'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Alert, Button, Form, Input, Typography } from 'antd'
import { ArrowLeftOutlined, MailOutlined } from '@ant-design/icons'
import { authClient } from '@/lib/auth-client'

export function ForgotPasswordForm() {
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)

  async function handleFinish({ email }: { email: string }) {
    setSubmitting(true)
    await authClient.requestPasswordReset({
      email: email.trim().toLowerCase(),
      redirectTo: '/reset-password',
    })
    setSubmitting(false)
    setSent(true)
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Typography.Title level={3} style={{ margin: 0 }}>
          Reset password
        </Typography.Title>
        <Typography.Text type="secondary">
          Enter your account email and we&apos;ll send you a reset link.
        </Typography.Text>
      </div>

      {sent ? (
        <Alert
          type="info"
          showIcon
          message="Check your inbox"
          description="If an account exists for that email, a reset link has been sent. The link expires in 30 minutes."
        />
      ) : (
        <Form layout="vertical" requiredMark={false} onFinish={handleFinish} disabled={submitting}>
          <Form.Item
            label="Email"
            name="email"
            rules={[
              { required: true, message: 'Enter your email.' },
              { type: 'email', message: 'Enter a valid email address.' },
            ]}
          >
            <Input size="large" prefix={<MailOutlined aria-hidden />} autoComplete="email" placeholder="name@company.com" />
          </Form.Item>
          <Button type="primary" htmlType="submit" size="large" block loading={submitting}>
            Send reset link
          </Button>
        </Form>
      )}

      <Link href="/login" className="flex items-center gap-2 text-sm font-medium text-brand hover:underline">
        <ArrowLeftOutlined aria-hidden />
        Back to sign in
      </Link>
    </div>
  )
}
