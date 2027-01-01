'use client'
import WorkspaceShell, { type WorkspaceNavGroup } from './WorkspaceShell'
import {
  LayoutDashboard,
  Building2,
  CreditCard,
  Layers3,
  CalendarDays,
  Calculator,
} from 'lucide-react'

const groups: WorkspaceNavGroup[] = [
  {
    label: 'Platform management',
    items: [
      {
        label: 'Overview & organizations',
        path: '/super-admin',
        icon: LayoutDashboard,
        exact: true,
      },
      { label: 'Branches', path: '/super-admin/branches', icon: Building2 },
    ],
  },
  {
    label: 'Subscriptions & billing',
    items: [
      { label: 'Subscriptions', path: '/super-admin/subscriptions', icon: CreditCard },
      { label: 'Packages', path: '/super-admin/plans', icon: Layers3 },
    ],
  },
  {
    label: 'Platform settings',
    items: [
      { label: 'Master holidays', path: '/super-admin/holidays', icon: CalendarDays },
      { label: 'Tax rates', path: '/super-admin/tds-slabs', icon: Calculator },
    ],
  },
]

export default function SuperAdminShell({ children }: { children: React.ReactNode }) {
  return (
    <WorkspaceShell groups={groups} roleLabel="Super Admin">
      {children}
    </WorkspaceShell>
  )
}
