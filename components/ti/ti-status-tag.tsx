import { Tag } from 'antd'
import { CheckCircleOutlined, ClockCircleOutlined, CloseCircleOutlined, EditOutlined } from '@ant-design/icons'
import { tiStatusLabels, type TiStatus } from '@/lib/ti/types'

const styles: Record<TiStatus, { color: string; icon: React.ReactNode }> = {
  pending_check: { color: 'processing', icon: <ClockCircleOutlined /> },
  checked: { color: 'success', icon: <CheckCircleOutlined /> },
  rejected: { color: 'error', icon: <CloseCircleOutlined /> },
}

/** A TI that nobody has prepared yet reads as "To prepare" instead of "Pending check". */
export function TiStatusTag({ status, prepared }: { status: TiStatus; prepared: boolean }) {
  if (status === 'pending_check' && !prepared) {
    return (
      <Tag color="warning" icon={<EditOutlined />} variant="filled">
        To prepare
      </Tag>
    )
  }
  const { color, icon } = styles[status]
  return (
    <Tag color={color} icon={icon} variant="filled">
      {tiStatusLabels[status]}
    </Tag>
  )
}
