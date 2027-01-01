'use client'
import WorkspaceShell, { type WorkspaceNavGroup } from './WorkspaceShell'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/auth-context'
import {
  BarChart3,
  QrCode,
  Clock,
  FileText,
  Users,
  CalendarDays,
  CreditCard,
  Settings,
  Calendar,
  Banknote,
  Receipt,
  Table2,
  Navigation,
  Building2,
  AlertTriangle,
} from 'lucide-react'
import { FeatureLockScreen } from './FeatureLock'
import BillingBanner from './BillingBanner'

interface NavItem {
  path: string
  labelNp: string
  labelEn: string
  icon: import('lucide-react').LucideIcon
  featureKey?: string
  // When true, item only appears for ORG_ADMIN — not SUPER_ADMIN or EMPLOYEE
  orgAdminOnly?: boolean
  // Phase 6 — when true, item is hidden from BRANCH_ADMIN.
  // Use for org-level pages (settings, billing, pay, holidays) that branch
  // admins should not see in their nav.
  hideForBranchAdmin?: boolean
  // Phase 9 — when true, item only appears for BRANCH_ADMIN.
  // Used for branch-scoped pages that don't make sense at the org level
  // (e.g. "My Branch" — ORG_ADMIN uses /admin/branches instead).
  branchAdminOnly?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { path: '/admin', labelNp: 'ड्यासबोर्ड', labelEn: 'Dashboard', icon: BarChart3 },
  {
    path: '/admin/qr',
    labelNp: 'QR कोड',
    labelEn: 'QR Code',
    icon: QrCode,
    featureKey: 'staticQR',
  },
  { path: '/admin/attendance', labelNp: 'उपस्थिति', labelEn: 'Attendance', icon: Clock },
  {
    path: '/admin/roster',
    labelNp: 'रोस्टर',
    labelEn: 'Roster',
    icon: Table2,
    orgAdminOnly: true,
    featureKey: 'roster',
  },
  // Phase 9 — ORG_ADMIN: list & edit geofence for branches in their org.
  // Hidden from BRANCH_ADMIN (they get the /admin/my-branch read-only view).
  {
    path: '/admin/branches',
    labelNp: 'शाखाहरू',
    labelEn: 'Branches',
    icon: Building2,
    orgAdminOnly: true,
    hideForBranchAdmin: true,
    featureKey: 'multiBranch',
  },
  // Phase 9 — BRANCH_ADMIN-only read-only view of their own branch's geofence.
  {
    path: '/admin/my-branch',
    labelNp: 'मेरो शाखा',
    labelEn: 'My Branch',
    icon: Building2,
    branchAdminOnly: true,
  },
  {
    path: '/admin/field-tracking',
    labelNp: 'फिल्ड ट्र्याकिङ',
    labelEn: 'Field Tracking',
    icon: Navigation,
    orgAdminOnly: true,
    featureKey: 'liveTracking',
  },
  {
    path: '/admin/reports',
    labelNp: 'प्रतिवेदन',
    labelEn: 'Reports',
    icon: FileText,
    featureKey: 'reports',
  },
  { path: '/users', labelNp: 'प्रयोगकर्ता', labelEn: 'Employees', icon: Users },
  { path: '/leaves', labelNp: 'बिदा', labelEn: 'Leaves', icon: CalendarDays, featureKey: 'leave' },
  { path: '/payroll', labelNp: 'तलब', labelEn: 'Payroll', icon: CreditCard, featureKey: 'payroll' },
  {
    path: '/holidays',
    labelNp: 'बिदाहरू',
    labelEn: 'Holidays',
    icon: Calendar,
    featureKey: 'holidaySync',
    hideForBranchAdmin: true,
  },
  {
    path: '/admin/billing',
    labelNp: 'योजना',
    labelEn: 'Plans & billing',
    icon: Receipt,
    orgAdminOnly: true,
    hideForBranchAdmin: true,
  },
  {
    path: '/settings',
    labelNp: 'सेटिङ्स',
    labelEn: 'Settings',
    icon: Settings,
    hideForBranchAdmin: true,
  },
  // Pay: only ORG_ADMIN should see this — SUPER_ADMIN manages billing differently
  {
    path: '/admin/pay',
    labelNp: 'भुक्तानी',
    labelEn: 'Renew subscription',
    icon: Banknote,
    orgAdminOnly: true,
    hideForBranchAdmin: true,
  },
]

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, language, features, hasInactiveEmployees, subscription,historicalReadOnly } = useAuth()
  const pathname = usePathname()
  const router = useRouter()
  const isNp = language === 'NEPALI'

  const featureMap: Record<string, boolean> = {
    // Display real plan capabilities; backend guards remain authoritative.
    staticQR: features.staticQR || features.rotatingQR,
    // Plan-gated nav items. These read the org's effective plan features from
    // the auth context, so a FREE-plan org (which has these off) hides the
    // corresponding nav items; OPERATIONS keeps them. Previously hardcoded to
    // true when only the all-features OPERATIONS plan existed.
    reports: features.reports,
    leave: features.leave,
    payroll: features.payroll,
    holidaySync: features.holidays,
    roster: features.roster,
    // Multi-branch is purely plan-gated.
    multiBranch: features.multiBranch,
    // Field tracking (live tracking) is purely plan-gated now — the per-org
    // switch was folded into featureFieldTracking 2026-06.
    liveTracking: features.fieldTracking,
  }

  // user.role may be 'SUPER_ADMIN' | 'ORG_ADMIN' | 'BRANCH_ADMIN' | 'EMPLOYEE'
  const isOrgAdmin = user?.role === 'ORG_ADMIN'
  const isBranchAdmin = user?.role === 'BRANCH_ADMIN'

  // A plan-gated item the org's plan doesn't include. SUPER_ADMIN bypasses all
  // gates (mirrors the backend feature guard), so nothing is locked for them.
  const isLockedItem = (item: NavItem) =>
    !!item.featureKey && user?.role !== 'SUPER_ADMIN' && featureMap[item.featureKey] === false

  // Role visibility is separate from plan capabilities. Unavailable links stay hidden; direct routes still show an appropriate feature lock.
  const historyRoutes=['/admin/attendance','/admin/reports','/users','/leaves','/payroll','/holidays','/admin/billing','/admin/pay']
  const historyRoute=historyRoutes.some(path=>pathname===path||pathname.startsWith(path+'/'))
  const visibleNav = NAV_ITEMS.filter((item) => {
    if (historicalReadOnly && item.path!=='/admin' && !historyRoutes.includes(item.path)) return false
    if (item.orgAdminOnly && !isOrgAdmin) return false
    if (item.hideForBranchAdmin && isBranchAdmin) return false
    if (item.branchAdminOnly && !isBranchAdmin) return false
    return true
  })

  const groupConfig = [
    {
      label: 'Workspace',
      paths: ['/admin', '/users', '/admin/attendance', '/admin/qr', '/admin/reports'],
    },
    { label: 'People & payroll', paths: ['/leaves', '/payroll'] },
    {
      label: 'Operations',
      paths: [
        '/admin/roster',
        '/holidays',
        '/admin/branches',
        '/admin/my-branch',
        '/admin/field-tracking',
      ],
    },
    { label: 'Account & settings', paths: ['/admin/billing', '/settings'] },
  ]
  const groups: WorkspaceNavGroup[] = groupConfig.map((group) => ({
    label: group.label,
    items: group.paths.flatMap((path) =>
      visibleNav
        .filter((i) => i.path === path && !isLockedItem(i))
        .map((i) => ({
          path: i.path,
          label: isNp ? i.labelNp : i.labelEn,
          icon: i.icon,
          exact: i.path === '/admin',
        })),
    ),
  }))
  const isActive = (path: string) => {
    if (path === '/admin') return pathname === '/admin'
    return pathname.startsWith(path)
  }

  // If the current route is a locked destination, show the upgrade screen in
  // place of the page so a gated feature reads as "upgrade to unlock" rather
  // than rendering a broken/empty page or a red API error.
  const lockedRoute = visibleNav.find((item) => isActive(item.path) && isLockedItem(item))
  const subscriptionBlocked =
    user?.role !== 'SUPER_ADMIN' &&
    (subscription?.operationalAccess === false || user?.planFeatures?.isActive === false) &&
    !['/admin/billing', '/admin/pay'].includes(pathname) && !(historicalReadOnly&&historyRoute)

  if (!user) return null

  return (
    <WorkspaceShell
      groups={groups}
      roleLabel={isBranchAdmin ? 'Branch admin' : 'Organization admin'}
      notifications={features.notifications&&!historicalReadOnly}
    >
      <BillingBanner />
      {historicalReadOnly&&<div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Read-only access. Existing records remain available; renew to record or change data.</div>}
      {hasInactiveEmployees && isOrgAdmin && !historicalReadOnly && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-3 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-6xl items-center gap-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <p className="flex-1 text-xs font-medium text-amber-800">
              {isNp
                ? 'कर्मचारी(हरू) ले १४+ दिनदेखि उपस्थिति जनाएका छैनन्। कृपया निष्क्रिय कर्मचारीहरू हटाउनुहोस् वा तिनीहरूलाई उपस्थित हुन भन्नुहोस्।'
                : 'Employee(s) have not clocked in for 14+ days. Remove inactive employees or have them clock in to restore full access.'}
            </p>
            <button
              onClick={() => router.push('/admin/inactive-employees')}
              className="shrink-0 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-amber-700"
            >
              {isNp ? 'व्यवस्थापन' : 'Manage'}
            </button>
          </div>
        </div>
      )}
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {subscriptionBlocked ? (
          <section className="mx-auto max-w-lg rounded-xl border border-amber-200 bg-white p-6">
            <h2 className="text-lg font-semibold">Subscription access paused</h2>
            <p className="mt-2 text-sm text-slate-600">
              {historicalReadOnly?'Your records remain available in Employees, Attendance, Reports and other eligible historical sections. Renew to resume operations.':'Your records are retained. Renew your subscription to restore access.'}
            </p>
            {isOrgAdmin && (
              <button
                onClick={() => router.push('/admin/billing')}
                className="ax-primary mt-4 rounded-lg px-4 py-2 text-sm text-white"
              >
                View subscription
              </button>
            )}
          </section>
        ) : lockedRoute ? (
          <FeatureLockScreen featureKey={lockedRoute.featureKey as string} isNp={isNp} />
        ) : (
          children
        )}
      </div>
    </WorkspaceShell>
  )
}
