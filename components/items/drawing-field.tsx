'use client'

import { InboxOutlined } from '@ant-design/icons'
import { App, Upload, type UploadFile } from 'antd'

export const DRAWING_ACCEPT = 'application/pdf,image/png,image/jpeg,image/webp'
const ALLOWED = DRAWING_ACCEPT.split(',')
const MAX_BYTES = 4 * 1024 * 1024

export type DrawingState = { file: File | null; removeExisting: boolean }

type Props = {
  itemId?: number
  existing: { fileName: string } | null
  value: DrawingState
  onChange: (value: DrawingState) => void
}

export function DrawingField({ itemId, existing, value, onChange }: Props) {
  const { message } = App.useApp()

  const fileList: UploadFile[] = value.file
    ? [{ uid: 'new', name: value.file.name, status: 'done' }]
    : existing && !value.removeExisting
      ? [{ uid: 'existing', name: existing.fileName, status: 'done', url: `/api/items/${itemId}/drawing` }]
      : []

  return (
    <Upload.Dragger
      accept={DRAWING_ACCEPT}
      maxCount={1}
      fileList={fileList}
      beforeUpload={(file) => {
        if (!ALLOWED.includes(file.type)) {
          message.error('Only PDF, PNG, JPEG or WebP drawings are allowed.')
          return Upload.LIST_IGNORE
        }
        if (file.size > MAX_BYTES) {
          message.error('Drawing must be under 4 MB.')
          return Upload.LIST_IGNORE
        }
        onChange({ file, removeExisting: Boolean(existing) })
        return false
      }}
      onRemove={() => {
        onChange({ file: null, removeExisting: Boolean(existing) })
        return true
      }}
    >
      <p className="ant-upload-drag-icon">
        <InboxOutlined />
      </p>
      <p className="ant-upload-text">Click or drag a drawing here</p>
      <p className="ant-upload-hint">PDF, PNG, JPEG or WebP, up to 4 MB. Uploaded when you save.</p>
    </Upload.Dragger>
  )
}
