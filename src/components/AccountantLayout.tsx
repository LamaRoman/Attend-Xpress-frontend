'use client'
import WorkspaceShell, { type WorkspaceNavGroup } from './WorkspaceShell'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/contexts/auth-context'
import { BarChart3, Clock, FileText, CalendarDays, CreditCard } from 'lucide-react'
import { FeatureLockScreen } from './FeatureLock'
import { t, Language } from '@/lib/i18n'

interface NavItem {
  path: string
  labelKey: string
  icon: import('lucide-react').LucideIcon
  // Short feature name (matches auth-context features.*). When the org's plan
  // doesn't include it, the item renders locked instead of being hidden.
  featureKey?: 'leave' | 'payroll' | 'reports'
}

const NAV_ITEMS: NavItem[] = [
  { path: '/accountant', labelKey: 'nav.dashboard', icon: BarChart3 },
  { path: '/accountant/attendance', labelKey: 'nav.attendance', icon: Clock },
  { path: '/leaves', labelKey: 'nav.leaves', icon: CalendarDays, featureKey: 'leave' },
  { path: '/payroll', labelKey: 'nav.payroll', icon: CreditCard, featureKey: 'payroll' },
  { path: '/accountant/reports', labelKey: 'nav.reports', icon: FileText, featureKey: 'reports' },
]

export default function AccountantLayout({ children }: { children: React.ReactNode }) {
  const { user, language, features,historicalReadOnly } = useAuth()
  const pathname = usePathname()
  const lang = language as Language

  const isActive = (path: string) => {
    if (path === '/accountant') return pathname === '/accountant'
    if (path === '/payroll') return pathname.startsWith('/payroll')
    return pathname.startsWith(path)
  }

  // Plan-gated item the org's plan doesn't include. SUPER_ADMIN bypasses gates.
  const isLockedItem = (item: NavItem) =>
    !!item.featureKey && user?.role !== 'SUPER_ADMIN' && features[item.featureKey] === false

  const lockedRoute = NAV_ITEMS.find((item) => isActive(item.path) && isLockedItem(item))

  if (!user) return null

  const groups: WorkspaceNavGroup[] = [
    {
      label: 'Workspace',
      items: NAV_ITEMS.filter(
        (i) =>
          ['/accountant', '/accountant/attendance', '/accountant/reports'].includes(i.path) &&
          !isLockedItem(i),
      ).map((i) => ({
        path: i.path,
        label: t(i.labelKey, lang),
        icon: i.icon,
        exact: i.path === '/accountant',
      })),
    },
    {
      label: 'People & payroll',
      items: NAV_ITEMS.filter(
        (i) => ['/leaves', '/payroll'].includes(i.path) && !isLockedItem(i),
      ).map((i) => ({ path: i.path, label: t(i.labelKey, lang), icon: i.icon })),
    },
  ]
  return (
    <WorkspaceShell groups={groups} roleLabel="Accountant" notifications={features.notifications&&!historicalReadOnly}>
      {historicalReadOnly&&<div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Read-only access. Existing records remain available; your organization must renew to record or change data.</div>}
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {historicalReadOnly&&pathname==='/accountant'?<section className="rounded-xl border bg-white p-5"><h2 className="text-lg font-semibold">Workspace is read-only</h2><p className="mt-2 text-sm text-slate-600">Open Attendance, Payroll or Reports to review eligible historical records.</p></section>:lockedRoute ? (
          <FeatureLockScreen
            featureKey={lockedRoute.featureKey as string}
            isNp={lang === 'NEPALI'}
          />
        ) : (
          children
        )}
      </div>
    </WorkspaceShell>
  )
}
