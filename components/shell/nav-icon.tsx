'use client'

import {
  AuditOutlined,
  BarcodeOutlined,
  CloudUploadOutlined,
  DatabaseOutlined,
  FileAddOutlined,
  FileTextOutlined,
  FunctionOutlined,
  HomeOutlined,
  ProfileOutlined,
  SettingOutlined,
  TableOutlined,
  TeamOutlined,
  ToolOutlined,
  UnlockOutlined,
} from '@ant-design/icons'
import type { NavIcon as NavIconName } from '@/lib/nav'

const icons: Record<NavIconName, React.ComponentType> = {
  home: HomeOutlined,
  workOrder: ToolOutlined,
  grid: TableOutlined,
  item: DatabaseOutlined,
  ti: FileTextOutlined,
  tiNew: FileAddOutlined,
  review: AuditOutlined,
  unlock: UnlockOutlined,
  label: BarcodeOutlined,
  users: TeamOutlined,
  settings: SettingOutlined,
  formula: FunctionOutlined,
  table: ProfileOutlined,
  migration: CloudUploadOutlined,
}

export function NavIcon({ name }: { name: NavIconName }) {
  const Icon = icons[name]
  return <Icon />
}
