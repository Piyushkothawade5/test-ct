export type Role = 'viewer' | 'user' | 'checker' | 'admin'

export const roleLabels: Record<Role, string> = {
  viewer: 'Viewer',
  user: 'User',
  checker: 'Checker',
  admin: 'Admin',
}

export type NavIcon =
  | 'home'
  | 'workOrder'
  | 'grid'
  | 'item'
  | 'ti'
  | 'tiNew'
  | 'review'
  | 'unlock'
  | 'label'
  | 'users'
  | 'settings'
  | 'formula'
  | 'table'
  | 'migration'

export type NavLink = {
  key: string
  label: string
  href: string
  icon: NavIcon
  roles: Role[]
  description: string
}

export type NavGroup = {
  key: string
  label: string
  icon: NavIcon
  children: NavLink[]
}

export type NavEntry = NavLink | NavGroup

const ALL: Role[] = ['viewer', 'user', 'checker', 'admin']

export const navigation: NavEntry[] = [
  {
    key: 'home',
    label: 'Home',
    href: '/',
    icon: 'home',
    roles: ALL,
    description: 'Overview of your modules and recent activity.',
  },
  {
    key: 'work-orders',
    label: 'Work Orders',
    icon: 'workOrder',
    children: [
      {
        key: 'wo-entry',
        label: 'Work Order entry',
        href: '/work-orders',
        icon: 'workOrder',
        roles: ['user'],
        description: 'Create and edit Work Orders against a master item.',
      },
      {
        key: 'wo-grid',
        label: 'Search grid',
        href: '/work-orders/grid',
        icon: 'grid',
        roles: ['user', 'checker', 'admin'],
        description: 'Spreadsheet-style view of all Work Orders with in-place editing.',
      },
      {
        key: 'items',
        label: 'Item master',
        href: '/items',
        icon: 'item',
        roles: ['user', 'checker', 'admin'],
        description: 'Create and edit items, core data and drawings.',
      },
    ],
  },
  {
    key: 'ti',
    label: 'Technical Instructions',
    icon: 'ti',
    children: [
      {
        key: 'ti-queue',
        label: 'My TI queue',
        href: '/ti/queue',
        icon: 'tiNew',
        roles: ['user'],
        description: 'Technical Instructions created from Work Orders, ready to complete and send for checking.',
      },
      {
        key: 'ti-register',
        label: 'TI register',
        href: '/ti',
        icon: 'ti',
        roles: ALL,
        description: 'Browse Technical Instructions and open issued documents.',
      },
      {
        key: 'ti-review',
        label: 'Review queue',
        href: '/ti/review',
        icon: 'review',
        roles: ['checker', 'admin'],
        description: 'Check or reject unchecked Technical Instructions.',
      },
      {
        key: 'ti-unlock',
        label: 'Unlock requests',
        href: '/ti/unlock-requests',
        icon: 'unlock',
        roles: ['admin'],
        description: 'Resolve requests to unlock checked records.',
      },
      {
        key: 'labels',
        label: 'Label printing',
        href: '/labels',
        icon: 'label',
        roles: ['user', 'admin'],
        description: 'Design label templates and print serials against checked TIs.',
      },
      {
        key: 'label-unlock',
        label: 'Label unlocks',
        href: '/labels/unlock-requests',
        icon: 'unlock',
        roles: ['admin'],
        description: 'Approve reprints once a TI has used all its serials.',
      },
    ],
  },
  {
    key: 'admin',
    label: 'Administration',
    icon: 'settings',
    children: [
      {
        key: 'admin-users',
        label: 'Users',
        href: '/admin/users',
        icon: 'users',
        roles: ['admin'],
        description: 'Create accounts, assign roles and set initials.',
      },
      {
        key: 'admin-settings',
        label: 'Settings',
        href: '/admin/settings',
        icon: 'settings',
        roles: ['admin'],
        description: 'Numbering, workflow, templates and other system rules.',
      },
      {
        key: 'admin-formulas',
        label: 'Formula Manager',
        href: '/admin/formulas',
        icon: 'formula',
        roles: ['admin'],
        description: 'Define, test and publish calculation formulas.',
      },
      {
        key: 'admin-reference',
        label: 'Reference tables',
        href: '/admin/reference-tables',
        icon: 'table',
        roles: ['admin'],
        description: 'SWG chart, core materials and other lookup tables.',
      },
      {
        key: 'admin-migration',
        label: 'Legacy migration',
        href: '/admin/migration',
        icon: 'migration',
        roles: ['admin'],
        description: 'Import legacy items and TIs and work through the review queue.',
      },
    ],
  },
]

export function isGroup(entry: NavEntry): entry is NavGroup {
  return 'children' in entry
}

export function toRole(value: unknown): Role {
  return value === 'user' || value === 'checker' || value === 'admin' ? value : 'viewer'
}

export function navForRole(role: Role): NavEntry[] {
  return navigation.flatMap<NavEntry>((entry) => {
    if (!isGroup(entry)) return entry.roles.includes(role) ? [entry] : []
    const children = entry.children.filter((child) => child.roles.includes(role))
    return children.length ? [{ ...entry, children }] : []
  })
}

export function allLinks(): NavLink[] {
  return navigation.flatMap((entry) => (isGroup(entry) ? entry.children : [entry]))
}

export function findLink(href: string): NavLink | undefined {
  return allLinks().find((link) => link.href === href)
}

export function findActiveLink(pathname: string): NavLink | undefined {
  return allLinks()
    .filter((link) => (link.href === '/' ? pathname === '/' : pathname === link.href || pathname.startsWith(`${link.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0]
}
