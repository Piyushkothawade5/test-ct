'use client'

import { useMemo, useState, useTransition } from 'react'
import { App, Button, Card, Form, Input, Modal, Select, Space, Switch, Table, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { KeyOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons'
import { createUserAction, resetPasswordAction, updateUserAction } from '@/app/actions/users'
import { roleLabels, type Role } from '@/lib/nav'
import type { UserRow } from '@/lib/users/service'

type FormValues = { name: string; email: string; initials?: string; role: Role; active: boolean; password?: string }

const roleOptions = (Object.keys(roleLabels) as Role[]).map((value) => ({ value, label: roleLabels[value] }))
const roleColor: Record<Role, string> = { admin: 'blue', checker: 'purple', user: 'green', viewer: 'default' }

export function UserManager({ initialUsers, currentUserId }: { initialUsers: UserRow[]; currentUserId: string }) {
  const { message } = App.useApp()
  const [users, setUsers] = useState(initialUsers)
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<UserRow | 'new' | null>(null)
  const [resetting, setResetting] = useState<UserRow | null>(null)
  const [pending, startTransition] = useTransition()
  const [form] = Form.useForm<FormValues>()
  const [resetForm] = Form.useForm<{ password: string }>()

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return users
    return users.filter((u) => [u.name, u.email, u.initials ?? '', roleLabels[u.role]].some((v) => v.toLowerCase().includes(q)))
  }, [users, search])

  const upsert = (row: UserRow) =>
    setUsers((prev) =>
      (prev.some((u) => u.id === row.id) ? prev.map((u) => (u.id === row.id ? row : u)) : [...prev, row]).sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    )

  const openNew = () => {
    form.resetFields()
    form.setFieldsValue({ role: 'user', active: true })
    setEditing('new')
  }

  const openEdit = (row: UserRow) => {
    form.setFieldsValue({ name: row.name, email: row.email, initials: row.initials ?? '', role: row.role, active: row.active })
    setEditing(row)
  }

  const closeEditor = () => {
    setEditing(null)
    form.resetFields()
  }

  const submit = (values: FormValues) => {
    startTransition(async () => {
      const payload = { ...values, initials: values.initials ?? '' }
      const result =
        editing === 'new' ? await createUserAction(payload) : await updateUserAction((editing as UserRow).id, payload)
      if (!result.ok) {
        message.error(result.error)
        return
      }
      upsert(result.data)
      message.success(editing === 'new' ? 'User created.' : 'User updated.')
      closeEditor()
    })
  }

  const submitReset = ({ password }: { password: string }) => {
    if (!resetting) return
    startTransition(async () => {
      const result = await resetPasswordAction(resetting.id, password)
      if (!result.ok) {
        message.error(result.error)
        return
      }
      message.success('Password reset. The user has been signed out everywhere.')
      setResetting(null)
      resetForm.resetFields()
    })
  }

  const toggleActive = (row: UserRow, active: boolean) => {
    startTransition(async () => {
      const result = await updateUserAction(row.id, { name: row.name, email: row.email, initials: row.initials ?? '', role: row.role, active })
      if (!result.ok) {
        message.error(result.error)
        return
      }
      upsert(result.data)
    })
  }

  const columns: ColumnsType<UserRow> = [
    { title: 'Name', dataIndex: 'name', key: 'name', sorter: (a, b) => a.name.localeCompare(b.name) },
    { title: 'Email', dataIndex: 'email', key: 'email', responsive: ['md'] },
    { title: 'Initials', dataIndex: 'initials', key: 'initials', width: 100, render: (v: string | null) => v ?? '—' },
    {
      title: 'Role',
      dataIndex: 'role',
      key: 'role',
      width: 120,
      filters: roleOptions.map((o) => ({ text: o.label, value: o.value })),
      onFilter: (value, row) => row.role === value,
      render: (role: Role) => <Tag color={roleColor[role]}>{roleLabels[role]}</Tag>,
    },
    {
      title: 'Active',
      dataIndex: 'active',
      key: 'active',
      width: 90,
      render: (active: boolean, row) => (
        <Switch
          checked={active}
          size="small"
          disabled={pending || row.id === currentUserId}
          aria-label={`${row.name} active`}
          onChange={(checked) => toggleActive(row, checked)}
        />
      ),
    },
    {
      title: 'Actions',
      key: 'actions',
      width: 210,
      render: (_, row) => (
        <Space size="small">
          <Button size="small" onClick={() => openEdit(row)}>
            Edit
          </Button>
          <Button size="small" icon={<KeyOutlined />} onClick={() => setResetting(row)}>
            Reset password
          </Button>
        </Space>
      ),
    },
  ]

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Input
          allowClear
          style={{ maxWidth: 320 }}
          prefix={<SearchOutlined />}
          placeholder="Search name, email, initials or role"
          aria-label="Search users"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Button type="primary" icon={<PlusOutlined />} onClick={openNew}>
          Add user
        </Button>
      </div>

      <Table<UserRow> rowKey="id" size="middle" columns={columns} dataSource={visible} pagination={{ pageSize: 15, hideOnSinglePage: true }} scroll={{ x: 'max-content' }} />

      <Modal
        title={editing === 'new' ? 'Add user' : 'Edit user'}
        open={editing !== null}
        onCancel={closeEditor}
        onOk={() => form.submit()}
        okText={editing === 'new' ? 'Create user' : 'Save changes'}
        confirmLoading={pending}
        forceRender
      >
        <Form form={form} layout="vertical" onFinish={submit} requiredMark="optional" className="pt-2">
          <Form.Item label="Full name" name="name" rules={[{ required: true, message: 'Enter a name' }, { max: 100 }]}>
            <Input autoComplete="off" />
          </Form.Item>
          <Form.Item label="Email" name="email" rules={[{ required: true, type: 'email', message: 'Enter a valid email' }]}>
            <Input autoComplete="off" />
          </Form.Item>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Form.Item
              label="Initials"
              name="initials"
              extra="1 to 5 letters, used on Technical Instructions."
              normalize={(v: string) => v?.toUpperCase()}
              rules={[{ pattern: /^[A-Za-z]{1,5}$/, message: '1 to 5 letters' }]}
            >
              <Input maxLength={5} autoComplete="off" />
            </Form.Item>
            <Form.Item label="Role" name="role" rules={[{ required: true }]}>
              <Select options={roleOptions} />
            </Form.Item>
          </div>
          {editing === 'new' && (
            <Form.Item label="Temporary password" name="password" rules={[{ required: true, min: 8, message: 'At least 8 characters' }]}>
              <Input.Password autoComplete="new-password" />
            </Form.Item>
          )}
          <Form.Item
            label="Active"
            name="active"
            valuePropName="checked"
            extra="Inactive users cannot sign in."
          >
            <Switch disabled={typeof editing === 'object' && editing?.id === currentUserId} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={resetting ? `Reset password for ${resetting.name}` : 'Reset password'}
        open={resetting !== null}
        onCancel={() => {
          setResetting(null)
          resetForm.resetFields()
        }}
        onOk={() => resetForm.submit()}
        okText="Reset password"
        confirmLoading={pending}
        forceRender
      >
        <Form form={resetForm} layout="vertical" onFinish={submitReset} className="pt-2">
          <Form.Item label="New password" name="password" rules={[{ required: true, min: 8, message: 'At least 8 characters' }]}>
            <Input.Password autoComplete="new-password" />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  )
}
