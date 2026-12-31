'use client'
import RecordSubscriptionPayment from '@/components/RecordSubscriptionPayment'
import { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/auth-context'
import { api } from '@/lib/api'
import { subscriptionStatus } from '@/lib/subscription-status'
import Link from 'next/link'
import { money } from '@/lib/billing-display'
import {
  Shield,
  Search,
  RefreshCw,
  ChevronDown,
  CheckCircle,
  Clock,
  XCircle,
  AlertTriangle,
  Users,
  Zap,
  CreditCard,
  StickyNote,
  BarChart3,
  Play,
  ToggleRight,
  ArrowLeft,
  RotateCcw,
  Banknote,
} from 'lucide-react'

// ── Types ─────────────────────────────────────────────────────
interface OrgSub {
  id: string
  status: string
  effectiveStatus?: string
  effectiveTier?: string | null
  trialOverlayActive?: boolean
  trialOverlayPlan?: {tier:string;displayName:string} | null
  trialOverlayStart?: string | null
  trialOverlayEnd?: string | null
  scheduledPlan?: {tier:string;displayName:string} | null
  scheduledCycle?: string | null
  scheduledStart?: string | null
  scheduledEnd?: string | null
  scheduledPaidAt?: string | null
  billingCycle: string
  isPriceLockedForever: boolean
  currentEmployeeCount: number
  employeeCount: number
  adminCount: number
  customPricePerEmployee: number | null
  customPriceExpiresAt: string | null
  customMaxEmployees?: number | null
  setupFeeAmount?: number | null
  trialEndsAt: string | null
  graceEndsAt: string | null
  currentPeriodEnd: string | null
  nextBillingDate: string | null
  paidAt: string | null
  setupFeeWaived: boolean
  setupFeeWaivedNote: string | null
  organization: { id: string; name: string; email: string }
  plan: { tier: string; displayName: string; pricePerEmployee: number; maxEmployees: number }
  adminNotes: Array<{ note: string; createdAt: string; createdBy: string }>
}

interface Pagination {
  page: number
  limit: number
  total: number
  pages: number
}

const STATUS_META: Record<
  string,
  { label: string; dot: string; badge: string; icon: typeof CheckCircle }
> = {
  ACTIVE: {
    label: 'Active',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: CheckCircle,
  },
  TRIALING: {
    label: 'Trial',
    dot: 'bg-blue-500',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    icon: Clock,
  },
  EXPIRED: {
    label: 'Expired',
    dot: 'bg-red-400',
    badge: 'bg-red-50 text-red-700 border-red-200',
    icon: XCircle,
  },
  GRACE_PERIOD: {
    label: 'Grace Period',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-400',
    icon: CheckCircle,
  },
  PAST_DUE: {
    label: 'Past due', dot: 'bg-amber-400', badge: 'bg-amber-50 text-amber-700 border-amber-200', icon: AlertTriangle,
  },
  SUSPENDED: {
    label: 'Suspended',
    dot: 'bg-orange-400',
    badge: 'bg-orange-50 text-orange-700 border-orange-200',
    icon: AlertTriangle,
  },
  CANCELLED: {
    label: 'Cancelled',
    dot: 'bg-slate-400',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    icon: XCircle,
  },
}

const FEATURE_KEYS = [
  { key: 'featureLeave', label: 'Leave Management' },
  { key: 'featureFullPayroll', label: 'Payroll' },
  { key: 'featureReports', label: 'Attendance reports' },
  { key: 'featurePayrollWorkflow', label: 'Payroll Workflow' },
  { key: 'featureFileDownload', label: 'File Downloads' },
  { key: 'featureNotifications', label: 'Notifications' },
  { key: 'featureOnboarding', label: 'Onboarding' },
  { key: 'featureManualCorrection', label: 'Manual Correction' },
  { key: 'featureAuditLog', label: 'Audit Log' },
  { key: 'featureRoster', label: 'Roster Management' },
  { key: 'featureHolidays', label: 'Holiday Management' },
  { key: 'featureMultiBranch', label: 'Multi-Branch' },
  { key: 'featureStaticQR', label: 'Static QR' },
  { key: 'featureRotatingQR', label: 'Rotating QR' },
  { key: 'featureDownloadReports', label: 'Download Reports' },
  { key: 'featureDownloadPayslips', label: 'Download Payslips' },
  { key: 'featureDownloadAuditLog', label: 'Download Audit Log' },
  { key: 'featureDownloadLeaveRecords', label: 'Download Leave Records' },
  { key: 'featureDocumentUpload', label: 'Document Upload' },
]

export default function SuperAdminSubscriptionsPage() {
  const { user, isLoading } = useAuth()
  const router = useRouter()

  const [subs, setSubs] = useState<OrgSub[]>([])
  const [asOf, setAsOf] = useState(() => Date.now())
  const [pagination, setPagination] = useState<Pagination | null>(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const requestSeq = useRef(0)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [paymentOrg, setPaymentOrg] = useState<{ id: string; name: string; purpose?: 'RENEW'|'CONVERT_TRIAL' } | null>(null)
  const [actionLoading, setActionLoading] = useState('')
  const [success, setSuccess] = useState('')
  const [error, setError] = useState('')
  const [noteInput, setNoteInput] = useState<Record<string, string>>({})
  const [priceInput, setPriceInput] = useState<Record<string, string>>({})
  const [priceExpiry, setPriceExpiry] = useState<Record<string, string>>({})
  const [suspendReason, setSuspendReason] = useState<Record<string, string>>({})
  const [extendDays, setExtendDays] = useState<Record<string, string>>({})
  const [trialReason, setTrialReason] = useState<Record<string, string>>({})
  const [manageAction, setManageAction] = useState<Record<string, string>>({})
  const [billingCycleInput, setBillingCycleInput] = useState<Record<string, string>>({})
  const [overrideLoading, setOverrideLoading] = useState('')
  // Tracks which org's reset button is in "confirm" mode
  const [resetConfirmId, setResetConfirmId] = useState<string | null>(null)
  const [waiveReason, setWaiveReason] = useState<Record<string, string>>({})
  // Available plans (for the tier dropdown) + the per-org selected tier.
  const [plans, setPlans] = useState<
    Array<{ tier: string; displayName: string; isActive: boolean }>
  >([])
  const [tierInput, setTierInput] = useState<Record<string, string>>({})

  const toggleOverride = async (
    orgId: string,
    featureKey: string,
    currentVal: boolean | null,
    planVal: boolean,
  ) => {
    let nextVal: boolean | null
    if (currentVal === null) nextVal = !planVal
    else if (currentVal === !planVal) nextVal = planVal
    else nextVal = null
    const overrideKey = 'override' + featureKey.charAt(0).toUpperCase() + featureKey.slice(1)
    setOverrideLoading(orgId + featureKey)
    const res = await api.patch(
      '/api/v1/super-admin/subscriptions/' + orgId + '/feature-overrides',
      { [overrideKey]: nextVal },
    )
    setOverrideLoading('')
    if (res.error) {
      flash(res.error.message, true)
    } else {
      flash('Override updated')
      loadSubs()
    }
  }

  // Resets custom price + all feature overrides in two sequential calls
  const resetToDefaults = async (sub: OrgSub) => {
    const orgId = sub.organization.id
    setActionLoading(orgId + 'reset')

    // Build a payload that nulls every override key
    const allNullOverrides = FEATURE_KEYS.reduce(
      (acc, f) => {
        const overrideKey = 'override' + f.key.charAt(0).toUpperCase() + f.key.slice(1)
        return { ...acc, [overrideKey]: null }
      },
      {} as Record<string, null>,
    )

    const priceRes = await api.patch(
      `/api/v1/super-admin/subscriptions/${orgId}/override-pricing`,
      { customPricePerEmployee: null },
    )
    const overrideRes = priceRes.error
      ? null
      : await api.patch(
          `/api/v1/super-admin/subscriptions/${orgId}/feature-overrides`,
          allNullOverrides,
        )
    setActionLoading('')
    setResetConfirmId(null)
    if (priceRes.error) flash(priceRes.error.message, true)
    else if (overrideRes?.error)
      flash(
        'Pricing reset, but feature exceptions were not all reset: ' + overrideRes.error.message,
        true,
      )
    else flash('Reset to plan defaults')
    loadSubs()
  }

  useEffect(() => {
    if (!isLoading && (!user || user.role !== 'SUPER_ADMIN')) router.push('/login')
  }, [user, isLoading, router])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (user?.role === 'SUPER_ADMIN') void loadSubs()
    }, 200)
    return () => clearTimeout(timer)
  }, [user, search, statusFilter, page])

  // Load the available plans once so the tier dropdown reflects whatever tiers
  // exist (FREE / STANDARD / OPERATIONS), rather than hardcoding a single one.
  useEffect(() => {
    if (user?.role !== 'SUPER_ADMIN') return
    api.get('/api/v1/super-admin/plans').then((res) => {
      if (res.data)
        setPlans(res.data as Array<{ tier: string; displayName: string; isActive: boolean }>)
    })
  }, [user])

  const loadSubs = useCallback(async () => {
    const seq = ++requestSeq.current
    setLoading(true)
    const params = new URLSearchParams({ page: String(page), limit: '20' })
    if (search) params.set('search', search)
    if (statusFilter) params.set('status', statusFilter)
    const res = await api.get(`/api/v1/super-admin/subscriptions?${params}`)
    if (seq !== requestSeq.current) return
    if (res.data) {
      const d = res.data as { subscriptions: OrgSub[]; pagination: Pagination }
      setAsOf(Date.now())
      setSubs(d.subscriptions)
      setPagination(d.pagination)
    } else {
      setSubs([])
      setPagination(null)
      setError(res.error?.message ?? 'Unable to load subscriptions.')
    }
    setLoading(false)
  }, [search, statusFilter, page])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const organization = params.get('organization')
    const name = params.get('name')
    if (organization && name) {
      setSearch(name.slice(0, 100))
      setExpandedId(organization)
    }
  }, [])

  const flash = (msg: string, isError = false) => {
    if (isError) {
      setError(msg)
      setTimeout(() => setError(''), 4000)
    } else {
      setSuccess(msg)
      setTimeout(() => setSuccess(''), 4000)
    }
  }

  const doAction = async (
    orgId: string,
    method: 'post' | 'patch',
    path: string,
    body: object,
    label: string,
  ) => {
    setActionLoading(orgId + path)
    const res =
      method === 'post'
        ? await api.post(`/api/v1/super-admin/subscriptions/${orgId}/${path}`, body)
        : await api.patch(`/api/v1/super-admin/subscriptions/${orgId}/${path}`, body)
    setActionLoading('')
    if (res.error) {
      flash(res.error.message, true)
      return false
    }
    flash(label)
    loadSubs()
    return true
  }

  const runTrialJob = async () => {
    if (
      !window.confirm(
        'Check all subscriptions for expired trials now? This runs the existing subscription expiry process.',
      )
    )
      return
    setActionLoading('trial-job')
    const res = await api.post('/api/v1/super-admin/subscriptions/run-trial-job', {})
    setActionLoading('')
    if (res.error) flash(res.error.message, true)
    else {
      flash('Trial expiry check completed')
      void loadSubs()
    }
  }

  return (
    <div className="min-h-screen bg-[#f4f7fa]">
      <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
        <header className="mb-7 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-teal-700">
              Subscriptions &amp; billing
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">Subscriptions</h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage plans, renewals and payment records.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={loadSubs}
              disabled={loading}
              className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-teal-50"
            >
              <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <details className="relative">
              <summary className="cursor-pointer rounded-lg border bg-white px-4 py-2.5 text-sm font-medium">
                More actions
              </summary>
              <div className="absolute right-0 z-20 mt-2 min-w-[220px] rounded-lg border bg-white p-2 shadow-lg">
                <button
                  onClick={runTrialJob}
                  disabled={actionLoading === 'trial-job'}
                  className="flex w-full items-center gap-2 rounded-lg p-3 text-left text-sm hover:bg-teal-50"
                >
                  <Play className="h-4 w-4" />
                  {actionLoading === 'trial-job' ? 'Checking…' : 'Run trial expiry check'}
                </button>
              </div>
            </details>
          </div>
        </header>
        {/* Alerts */}
        {error && (
          <div className="mb-5 flex items-center gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
            <span className="text-xs font-medium text-rose-700">{error}</span>
          </div>
        )}
        {success && (
          <div className="mb-5 flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3">
            <CheckCircle className="h-4 w-4 shrink-0 text-emerald-500" />
            <span className="text-xs font-medium text-emerald-700">{success}</span>
          </div>
        )}

        {/* Totals reflect the filtered page, not a misleading global aggregate. */}
        {pagination && (
          <section className="mb-7">
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {[
                {
                  label: search || statusFilter ? 'Matching organizations' : 'Total organizations',
                  value: pagination.total,
                  icon: Users,
                  tone: 'bg-teal-50 text-teal-800',
                },
                {
                  label: 'On trial',
                  value: subs.filter((s) => (s.effectiveStatus ?? s.status) === 'TRIALING').length,
                  icon: Clock,
                  tone: 'bg-blue-50 text-blue-700',
                },
                {
                  label: 'Active subscriptions',
                  value: subs.filter((s) => (s.effectiveStatus ?? s.status) === 'ACTIVE').length,
                  icon: CheckCircle,
                  tone: 'bg-teal-50 text-teal-800',
                },
                {
                  label: 'Needs attention',
                  value: subs.filter(
                    (s) => !['TRIALING', 'ACTIVE'].includes(s.effectiveStatus ?? s.status),
                  ).length,
                  icon: AlertTriangle,
                  tone: 'bg-amber-50 text-amber-800',
                },
              ].map((item) => (
                <div key={item.label} className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 sm:gap-3">
                  <span className={`shrink-0 rounded-lg p-2 ${item.tone}`}>
                    <item.icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold leading-5 text-slate-600">{item.label}</p>
                    <p className="mt-0.5 text-2xl font-bold leading-8 tabular-nums">{item.value.toLocaleString()}</p>
                  </div>
                </div>
              ))}
            </div>
            {pagination.pages > 1 && (
              <p className="mt-2 text-xs text-slate-500">
                Status counts are for the current page; matching organizations is the full filtered
                total.
              </p>
            )}
          </section>
        )}
        {/* Toolbar */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-semibold text-slate-900">Organization subscriptions</h2>
            {pagination && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                {pagination.total}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search organizations..."
                value={search}
                onChange={(e) => {
                  setPage(1)
                  setExpandedId(null)
                  setSearch(e.target.value)
                }}
                className="w-72 max-w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-4 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => {
                setPage(1)
                setExpandedId(null)
                setStatusFilter(e.target.value)
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-200"
            >
              <option value="">All Statuses</option>
              {Object.entries(STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 py-20">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-slate-800" />
          </div>
        ) : subs.length === 0 ? (
          <div className="rounded-xl border border-slate-200 p-16 text-center">
            <p className="text-sm text-slate-500">No subscriptions found</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            {/* Table header */}
            <div className="ax-table-heading hidden grid-cols-12 gap-4 border-b border-slate-200 bg-slate-50 px-5 py-3 lg:grid">
              <div className="col-span-4 text-sm font-semibold text-slate-600">Organization</div>
              <div className="col-span-2 text-sm font-semibold text-slate-600">Plan</div>
              <div className="col-span-2 text-sm font-semibold text-slate-600">Billable staff</div>
              <div className="col-span-2 text-sm font-semibold text-slate-600">Monthly rate</div>
              <div className="col-span-2 text-sm font-semibold text-slate-600">Status</div>
            </div>

            <div className="divide-y divide-slate-100">
              {subs.map((sub) => {
                const effectiveStatus = sub.effectiveStatus ?? sub.status
                const meta = STATUS_META[effectiveStatus] ?? {
                  label: 'Unassigned',
                  dot: 'bg-slate-400',
                  badge: 'bg-slate-50 text-slate-700 border-slate-200',
                  icon: AlertTriangle,
                }
                const isExpanded = expandedId === sub.organization.id
                const effectivePrice =
                  sub.customPricePerEmployee !== null &&
                  (sub.isPriceLockedForever ||
                    !sub.customPriceExpiresAt ||
                    Date.parse(sub.customPriceExpiresAt) > asOf)
                    ? sub.customPricePerEmployee
                    : sub.plan.pricePerEmployee
                const orgId = sub.organization.id

                // Count how many feature overrides are active
                const activeOverrides = FEATURE_KEYS.filter((f) => {
                  const overrideKey = ('override' +
                    f.key.charAt(0).toUpperCase() +
                    f.key.slice(1)) as keyof OrgSub
                  const v = (sub as any)[overrideKey]
                  return v !== null && v !== undefined
                }).length

                const hasAnyOverride = sub.customPricePerEmployee !== null || activeOverrides > 0
                const isResetConfirming = resetConfirmId === orgId
                const chosenAction = manageAction[orgId] ?? ''
                const hasCurrentPaidTerm = !!sub.paidAt && !!(sub.nextBillingDate ?? sub.currentPeriodEnd) &&
                  Date.parse((sub.nextBillingDate ?? sub.currentPeriodEnd)!) > asOf
                const activeTrial = !sub.paidAt && ['TRIALING', 'GRACE_PERIOD'].includes(effectiveStatus)
                const assistedTrial = !sub.paidAt && effectiveStatus === 'EXPIRED'
                const canEditPlan = !sub.scheduledPaidAt && !hasCurrentPaidTerm && !['SUSPENDED','CANCELLED'].includes(effectiveStatus)
                const overlayActive = sub.trialOverlayActive === true
                const higherTrialPlans = plans.filter(pl=>pl.isActive && ((sub.plan.tier==='BASIC' && ['STANDARD','PRO'].includes(pl.tier)) || (sub.plan.tier==='STANDARD' && pl.tier==='PRO')))
                const canGrantOverlay = !overlayActive && !['SUSPENDED','CANCELLED','NO_SUBSCRIPTION'].includes(effectiveStatus) && !activeTrial && higherTrialPlans.length > 0
                const overlayAction = ['overlay-grant','overlay-extend','overlay-shorten','overlay-end'].includes(chosenAction)
                const canPay = !sub.scheduledPaidAt && sub.plan.tier !== 'FREE' && !['NO_SUBSCRIPTION','CANCELLED'].includes(effectiveStatus)
                const dateLabel = (value: string | null) => value ? new Date(value).toLocaleString('en-GB', { timeZone: 'Asia/Kathmandu', day: 'numeric', month: 'short', year:'numeric', hour:'2-digit', minute:'2-digit' }) : '—'
                const resetAction = () => {
                  setManageAction(p => ({...p, [orgId]: ''}))
                  setTierInput(p => ({...p, [orgId]: ['BASIC','STANDARD','PRO'].includes(sub.plan.tier) ? sub.plan.tier : 'BASIC'}))
                  setBillingCycleInput(p => ({...p, [orgId]: sub.billingCycle}))
                  setTrialReason(p => ({...p, [orgId]: ''}))
                  setExtendDays(p => ({...p, [orgId]: ''}))
                }


                return (
                  <div key={sub.id}>
                    {/* Full row is a real keyboard-accessible button. */}
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      className="ax-row grid w-full grid-cols-2 items-center gap-x-4 gap-y-2 px-5 py-3 text-left lg:grid-cols-12"
                      onClick={() => setExpandedId(isExpanded ? null : orgId)}
                    >
                      <div className="col-span-2 flex min-w-0 items-center gap-3 lg:col-span-4">
                        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-800">
                          <Shield className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-base font-semibold">
                            {sub.organization.name}
                          </p>
                          <p className="mt-0.5 truncate text-sm text-slate-600">
                            {sub.organization.email || '—'}
                          </p>
                        </div>
                      </div>
                      <div className="lg:col-span-2">
                        <p className="text-xs text-slate-500 lg:hidden">Package</p>
                        <p className="text-lg font-semibold leading-6">{sub.plan.displayName}</p>
                        {overlayActive && <p className="text-xs font-semibold text-teal-700">{sub.trialOverlayPlan?.displayName} trial</p>}
                        <p className="text-sm text-slate-600">
                          {sub.billingCycle === 'ANNUAL' ? 'Annual' : 'Monthly'}
                        </p>
                      </div>
                      <div className="lg:col-span-2">
                        <p className="text-xs text-slate-500 lg:hidden">Billable staff</p>
                        <p className="text-base font-semibold tabular-nums">{sub.employeeCount}</p>
                        <p className="text-sm text-slate-600">
                          {sub.adminCount} org admin{sub.adminCount !== 1 ? 's' : ''}
                        </p>
                      </div>
                      <div className="lg:col-span-2">
                        <p className="text-xs text-slate-500 lg:hidden">Monthly rate</p>
                        <p className="text-base font-semibold tabular-nums">
                          {money(Number(effectivePrice))}
                        </p>
                        <p className="text-sm text-slate-600">per active employee</p>
                      </div>
                      <div className="flex items-center justify-between gap-2 lg:col-span-2">
                        <div>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${meta.badge}`}
                          >
                            <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                            {meta.label}
                          </span>
                          {subscriptionStatus(sub).daysLeft != null && (
                            <p className="mt-1 text-xs text-slate-600">
                              {subscriptionStatus(sub).daysLeft} days left
                            </p>
                          )}
                        </div>
                        <ChevronDown
                          className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                        />
                      </div>
                    </button>

                    {/* Expanded panel */}
                    {isExpanded && (
                      <div className="space-y-6 border-t border-teal-100 bg-[#f4faf8] px-5 py-6">
                        {/* ── Reset to defaults bar ── */}
                        {hasAnyOverride && (
                          <div
                            className={`rounded-lg border transition-colors ${
                              isResetConfirming
                                ? 'border-amber-200 bg-amber-50'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            {!isResetConfirming ? (
                              /* Idle state — subtle strip */
                              <div className="flex items-center justify-between px-4 py-2.5">
                                <div className="flex items-center gap-2 text-xs text-slate-500">
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  <span>
                                    This org has
                                    {sub.customPricePerEmployee !== null && activeOverrides > 0
                                      ? ` a custom price and ${activeOverrides} feature override${activeOverrides > 1 ? 's' : ''}`
                                      : sub.customPricePerEmployee !== null
                                        ? ' a custom price override'
                                        : ` ${activeOverrides} feature override${activeOverrides > 1 ? 's' : ''}`}{' '}
                                    active.
                                  </span>
                                </div>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setResetConfirmId(orgId)
                                  }}
                                  className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                                >
                                  Reset to plan defaults
                                </button>
                              </div>
                            ) : (
                              /* Confirm state — shows exactly what will be wiped */
                              <div className="space-y-3 px-4 py-3">
                                <div className="flex items-center gap-2">
                                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                                  <p className="text-xs font-semibold text-amber-900">
                                    Reset all overrides for{' '}
                                    <span className="font-bold">{sub.organization.name}</span>?
                                  </p>
                                </div>

                                {/* What will be cleared */}
                                <div className="grid grid-cols-2 gap-2 text-[11px]">
                                  <div className="space-y-1">
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                      Custom pricing
                                    </p>
                                    {sub.customPricePerEmployee !== null ? (
                                      <p className="text-slate-700">
                                        Rs. {sub.customPricePerEmployee}/emp
                                        <span className="ml-1 text-slate-400">→</span>
                                        <span className="ml-1 text-slate-700">
                                          Rs. {sub.plan.pricePerEmployee}/emp (
                                          {sub.plan.displayName} default)
                                        </span>
                                      </p>
                                    ) : (
                                      <p className="text-slate-400">No custom price set</p>
                                    )}
                                  </div>
                                  <div className="space-y-1">
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                      Feature overrides
                                    </p>
                                    {activeOverrides > 0 ? (
                                      <p className="text-slate-700">
                                        {activeOverrides} override{activeOverrides > 1 ? 's' : ''}{' '}
                                        will revert to {sub.plan.displayName} plan defaults
                                      </p>
                                    ) : (
                                      <p className="text-slate-400">No feature overrides set</p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 border-t border-amber-200 pt-1">
                                  <button
                                    disabled={actionLoading === orgId + 'reset'}
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      resetToDefaults(sub)
                                    }}
                                    className="rounded-md bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-50"
                                  >
                                    {actionLoading === orgId + 'reset'
                                      ? 'Resetting...'
                                      : 'Confirm reset'}
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      setResetConfirmId(null)
                                    }}
                                    className="rounded-md border border-amber-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-200 hover:bg-white hover:text-slate-900"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        <section className="rounded-xl border border-slate-200 bg-white p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <h3 className="flex items-center gap-2 text-lg font-semibold"><CreditCard className="h-5 w-5 text-teal-700"/> Subscription</h3>
                              <p className="mt-1 text-sm text-slate-600">Package access, trials and verified payments.</p>
                            </div>
                            <Link href="/super-admin/plans" className="text-sm font-semibold text-teal-700 hover:underline">Plan settings</Link>
                          </div>
                          <div className="mt-3 rounded-lg border border-slate-200 p-3">
                            <div className="flex flex-wrap items-center gap-2"><span className="text-lg font-semibold">{sub.plan.displayName}</span><span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${meta.badge}`}>{meta.label}</span><span className="text-sm text-slate-600">{sub.billingCycle === 'ANNUAL' ? 'Annual' : 'Monthly'}</span></div>
                            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm lg:grid-cols-3">
                              <div><dt className="text-xs text-slate-500">Active billable employees</dt><dd className="font-semibold">{sub.employeeCount}</dd></div>
                              <div><dt className="text-xs text-slate-500">Monthly rate per employee</dt><dd className="font-semibold">{money(Number(effectivePrice))}</dd></div>
                              <div><dt className="text-xs text-slate-500">Indicative monthly total</dt><dd className="font-semibold">{money(sub.employeeCount * Number(effectivePrice))}</dd></div>
                              <div><dt className="text-xs text-slate-500">{overlayActive ? 'Temporary trial ends' : 'Trial ends'}</dt><dd className="font-medium">{dateLabel(overlayActive ? sub.trialOverlayEnd ?? null : sub.trialEndsAt)}</dd>{overlayActive && <p className="text-xs text-teal-700">{sub.trialOverlayPlan?.displayName} temporary access</p>}</div>
                              <div><dt className="text-xs text-slate-500">Paid until / renewal</dt><dd className="font-medium">{dateLabel(sub.nextBillingDate ?? sub.currentPeriodEnd)}</dd></div>
                              <div><dt className="text-xs text-slate-500">Grace ends</dt><dd className="font-medium">{dateLabel(sub.graceEndsAt)}</dd></div>
                            </dl>
                            {sub.scheduledPlan && <div className="mt-3 rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-900"><p className="font-semibold">Next: {sub.scheduledPlan.displayName} · {sub.scheduledCycle==='ANNUAL'?'Annual':'Monthly'}</p><p className="mt-1">{sub.scheduledPaidAt?'Payment recorded; takes effect':'Awaiting payment; intended to start'} {dateLabel(sub.scheduledStart??null)}.</p>{sub.scheduledPaidAt&&<p className="mt-1">Coverage through {dateLabel(sub.scheduledEnd??null)}. A confirmed receipt cannot be silently cancelled.</p>}</div>}
                            <p className="mt-3 text-xs text-slate-500">All dates are Nepal time. Expiry does not delete records. The verified renewal quote determines the actual amount, including annual terms.</p>
                          </div>
                          <div className="mt-4">
                            <label className="block text-sm font-semibold" htmlFor={`subscription-action-${orgId}`}>Manage subscription</label>
                            <select id={`subscription-action-${orgId}`} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={chosenAction} onChange={e=>{
                              resetAction()
                              setManageAction(p=>({...p,[orgId]:e.target.value}))
                              if(e.target.value==='overlay-grant') setTierInput(p=>({...p,[orgId]:higherTrialPlans[0]?.tier??'STANDARD'}))
                            }}>
                              <option value="">Select an action</option>
                              {canEditPlan && <option value="assign">Assign / change package</option>}
                              {canPay && <option value="renew">{sub.scheduledPlan?'Record payment for next plan':'Record payment & renew'}</option>}
                              {hasCurrentPaidTerm && !sub.scheduledPlan && !['SUSPENDED','CANCELLED'].includes(effectiveStatus) && <option value="schedule">Schedule plan for renewal</option>}
                              {sub.scheduledPlan && !sub.scheduledPaidAt && <option value="cancel-schedule">Cancel unpaid schedule</option>}
                              {canEditPlan && (activeTrial || assistedTrial || effectiveStatus === 'NO_SUBSCRIPTION') && <option value="trial">Grant / restart trial</option>}
                              {(activeTrial || assistedTrial) && !overlayActive && <option value="extend">Extend trial</option>}
                              {canGrantOverlay && <option value="overlay-grant">Grant higher-plan trial</option>}
                              {overlayActive && <>{!sub.scheduledPlan && <option value="overlay-convert">Convert trial to paid plan</option>}<option value="overlay-extend">Extend temporary trial</option><option value="overlay-shorten">Shorten temporary trial</option><option value="overlay-end">End temporary trial</option></>}
                            </select>
                            {hasCurrentPaidTerm && <p className="mt-2 text-xs text-slate-600">The existing paid term is protected. Schedule a different package for its renewal date.</p>}
                          </div>
                          {(chosenAction === 'assign' || chosenAction === 'trial') && canEditPlan && (
                            <form className="mt-3 space-y-3 rounded-lg border border-teal-100 bg-[#f4faf8] p-3" onSubmit={async e=>{
                              e.preventDefault()
                              if (!trialReason[orgId]?.trim()) return
                              const tier = tierInput[orgId] ?? sub.plan.tier
                              const cycle = billingCycleInput[orgId] ?? sub.billingCycle
                              if (!window.confirm(chosenAction === 'trial' ? 'Grant or restart the configured trial for this organization? Existing payment history will be retained.' : 'Change this organization’s package and billing cycle? A tier change clears tier-specific exceptions. No payment is recorded.')) return
                              const ok = await doAction(orgId,'post','assign-tier',{tier,billingCycle:cycle,note:trialReason[orgId].trim(),...(chosenAction==='trial'?{forceTrial:true}:{})}, chosenAction==='trial'?'Trial granted':'Package updated')
                              if (ok) resetAction()
                            }}>
                              <h4 className="font-semibold">{chosenAction==='trial'?'Grant / restart trial':'Assign / change package'}</h4>
                              <label className="block text-sm font-medium">Package<select aria-label="Subscription package" required className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2" value={tierInput[orgId] ?? sub.plan.tier} onChange={e=>setTierInput(p=>({...p,[orgId]:e.target.value}))}>{plans.filter(pl=>pl.isActive && ['BASIC','STANDARD','PRO'].includes(pl.tier)).map(pl=><option key={pl.tier} value={pl.tier}>{pl.displayName}</option>)}</select></label>
                              <label className="block text-sm font-medium">Billing cycle<select aria-label="Billing cycle" className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2" value={billingCycleInput[orgId] ?? sub.billingCycle} onChange={e=>setBillingCycleInput(p=>({...p,[orgId]:e.target.value}))}><option value="MONTHLY">Monthly</option><option value="ANNUAL">Annual</option></select></label>
                              {chosenAction==='trial' && <p className="text-sm text-slate-600">Uses the selected package’s configured trial duration. This does not charge the organization.</p>}
                              <label className="block text-sm font-medium">Reason / change note<textarea required maxLength={500} rows={2} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2" value={trialReason[orgId] ?? ''} onChange={e=>setTrialReason(p=>({...p,[orgId]:e.target.value}))}/></label>
                              <div className="flex flex-wrap gap-2"><button type="submit" disabled={!!actionLoading || !trialReason[orgId]?.trim() || !plans.some(pl=>pl.tier===(tierInput[orgId]??sub.plan.tier)&&pl.isActive&&['BASIC','STANDARD','PRO'].includes(pl.tier))} className="ax-primary rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50">Review and save</button><button type="button" onClick={resetAction} className="rounded-lg border px-4 py-2 text-sm">Cancel</button></div>
                            </form>
                          )}
                          {chosenAction==='renew' && canPay && <div className="mt-3 rounded-lg border border-teal-100 bg-[#f4faf8] p-3">
                            <h4 className="font-semibold">Record payment &amp; renew</h4><p className="mt-1 text-sm text-slate-600">Review the live quote and record only money actually received. Nothing is charged automatically.</p>
                            <div className="mt-3 flex flex-wrap gap-2"><button onClick={()=>setPaymentOrg({id:orgId,name:sub.organization.name})} className="ax-primary rounded-lg px-4 py-2 text-sm font-semibold">Review payment quote</button><button onClick={resetAction} className="rounded-lg border px-4 py-2 text-sm">Cancel</button></div>
                          </div>}
                          {chosenAction==='extend' && (activeTrial || assistedTrial) && <form className="mt-3 space-y-3 rounded-lg border border-teal-100 bg-[#f4faf8] p-3" onSubmit={async e=>{
                            e.preventDefault()
                            const days=Number(extendDays[orgId])
                            const note=trialReason[orgId]?.trim()
                            if(!Number.isInteger(days)||days<1||days>365||!note) return
                            if(!window.confirm(`Extend trial for ${sub.organization.name} by ${days} day(s)? No payment will be recorded.`)) return
                            if(await doAction(orgId,'patch','extend-trial',{days,note},'Trial extended')) resetAction()
                          }}>
                            <h4 className="font-semibold">Extend trial</h4>
                            <label className="block text-sm font-medium">Additional trial days<input required min={1} max={365} step={1} type="number" className="mt-1 w-full rounded-lg border bg-white px-3 py-2" value={extendDays[orgId]??''} onChange={e=>setExtendDays(p=>({...p,[orgId]:e.target.value}))}/></label>
                            <label className="block text-sm font-medium">Reason / change note<textarea required maxLength={500} rows={2} className="mt-1 w-full rounded-lg border bg-white px-3 py-2" value={trialReason[orgId]??''} onChange={e=>setTrialReason(p=>({...p,[orgId]:e.target.value}))}/></label>
                            <div className="flex flex-wrap gap-2"><button type="submit" disabled={!!actionLoading || !trialReason[orgId]?.trim() || !extendDays[orgId]} className="ax-primary rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50">Review and save</button><button type="button" onClick={resetAction} className="rounded-lg border px-4 py-2 text-sm">Cancel</button></div>
                          </form>}
                          {['schedule','cancel-schedule'].includes(chosenAction) && <form className="mt-3 space-y-3 rounded-lg border border-teal-100 bg-[#f4faf8] p-3" onSubmit={async e=>{
                            e.preventDefault()
                            const note=trialReason[orgId]?.trim()??''
                            if(note.length<5)return
                            const action=chosenAction==='schedule'?'schedule':'cancel'
                            if(!window.confirm(action==='schedule'?'Schedule the new package for renewal? It will not grant access until a verified payment is recorded.':'Cancel the unpaid scheduled change? Existing coverage is unchanged.'))return
                            if(await doAction(orgId,'post','scheduled-plan',{action,note,...(action==='schedule'?{tier:tierInput[orgId]??sub.plan.tier,cycle:billingCycleInput[orgId]??sub.billingCycle}:{})},action==='schedule'?'Next plan scheduled':'Unpaid schedule cancelled'))resetAction()
                          }}>
                            <h4 className="font-semibold">{chosenAction==='schedule'?'Schedule a new package':'Cancel unpaid schedule'}</h4>
                            <p className="text-sm text-slate-600">Current paid coverage continues until its renewal date. Scheduling alone does not charge money or activate the new package.</p>
                            {chosenAction==='schedule' && <>
                              <label className="block text-sm font-medium">Next package<select required className="mt-1 w-full rounded-lg border bg-white px-3 py-2" value={tierInput[orgId]??sub.plan.tier} onChange={e=>setTierInput(p=>({...p,[orgId]:e.target.value}))}>{plans.filter(pl=>pl.isActive&&['BASIC','STANDARD','PRO'].includes(pl.tier)).map(pl=><option key={pl.tier} value={pl.tier}>{pl.displayName}</option>)}</select></label>
                              <label className="block text-sm font-medium">Next billing cycle<select className="mt-1 w-full rounded-lg border bg-white px-3 py-2" value={billingCycleInput[orgId]??sub.billingCycle} onChange={e=>setBillingCycleInput(p=>({...p,[orgId]:e.target.value}))}><option value="MONTHLY">Monthly</option><option value="ANNUAL">Annual</option></select></label>
                            </>}
                            <label className="block text-sm font-medium">Reason / change note<textarea required minLength={5} maxLength={500} rows={2} className="mt-1 w-full rounded-lg border bg-white px-3 py-2" value={trialReason[orgId]??''} onChange={e=>setTrialReason(p=>({...p,[orgId]:e.target.value}))}/></label>
                            <div className="flex gap-2"><button type="submit" disabled={!!actionLoading||(trialReason[orgId]?.trim().length??0)<5} className="ax-primary rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50">Review and save</button><button type="button" onClick={resetAction} className="rounded-lg border px-4 py-2 text-sm">Cancel</button></div>
                          </form>}
                          {chosenAction==='overlay-convert' && overlayActive && <div className="mt-3 rounded-lg border border-teal-100 bg-[#f4faf8] p-3"><h4 className="font-semibold">Convert trial to paid plan</h4><p className="mt-1 text-sm text-slate-600">Review the trial package’s actual employee-based price and record only a verified receipt. The new paid term starts on payment; the previous term is retained in history, not automatically credited.</p><div className="mt-3 flex gap-2"><button onClick={()=>setPaymentOrg({id:orgId,name:sub.organization.name,purpose:'CONVERT_TRIAL'})} className="ax-primary rounded-lg px-4 py-2 text-sm font-semibold">Review conversion quote</button><button onClick={resetAction} className="rounded-lg border px-4 py-2 text-sm">Cancel</button></div></div>}
                          {overlayAction && <form className="mt-3 space-y-3 rounded-lg border border-teal-100 bg-[#f4faf8] p-3" onSubmit={async e=>{
                            e.preventDefault()
                            const action=chosenAction.replace('overlay-','')
                            const note=trialReason[orgId]?.trim()??''
                            const days=Number(extendDays[orgId])
                            const tier=tierInput[orgId]??higherTrialPlans[0]?.tier
                            if(note.length<5 || (action!=='end' && (!Number.isInteger(days)||days<1||days>365))) return
                            if(!window.confirm('Save this temporary trial change? Existing paid coverage and receipts will not change.'))return
                            if(await doAction(orgId,'post','trial-overlay',{action,note,...(action==='grant'?{tier}:{}),...(action!=='end'?{days}: {})},'Temporary trial updated')) resetAction()
                          }}>
                            <h4 className="font-semibold">{chosenAction==='overlay-grant'?'Grant higher-plan trial':chosenAction==='overlay-extend'?'Extend temporary trial':chosenAction==='overlay-shorten'?'Shorten temporary trial':'End temporary trial'}</h4>
                            <p className="text-sm text-slate-600">The paid subscription remains separate. When the trial ends, any still-valid paid plan resumes automatically.</p>
                            {chosenAction==='overlay-grant' && <label className="block text-sm font-medium">Trial package<select required className="mt-1 w-full rounded-lg border bg-white px-3 py-2" value={tierInput[orgId]??higherTrialPlans[0]?.tier} onChange={e=>setTierInput(p=>({...p,[orgId]:e.target.value}))}>{higherTrialPlans.map(pl=><option key={pl.tier} value={pl.tier}>{pl.displayName}</option>)}</select></label>}
                            {chosenAction!=='overlay-end' && <label className="block text-sm font-medium">{chosenAction==='overlay-grant'?'Trial days':chosenAction==='overlay-extend'?'Additional days':'Days to subtract'}<input required min={1} max={365} step={1} type="number" className="mt-1 w-full rounded-lg border bg-white px-3 py-2" value={extendDays[orgId]??''} onChange={e=>setExtendDays(p=>({...p,[orgId]:e.target.value}))}/></label>}
                            <label className="block text-sm font-medium">Reason / change note<textarea required minLength={5} maxLength={500} rows={2} className="mt-1 w-full rounded-lg border bg-white px-3 py-2" value={trialReason[orgId]??''} onChange={e=>setTrialReason(p=>({...p,[orgId]:e.target.value}))}/></label>
                            <div className="flex gap-2"><button type="submit" disabled={!!actionLoading || (trialReason[orgId]?.trim().length??0)<5} className="ax-primary rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50">Review and save</button><button type="button" onClick={resetAction} className="rounded-lg border px-4 py-2 text-sm">Cancel</button></div>
                          </form>}
                          {effectiveStatus !== 'NO_SUBSCRIPTION' && <div className="mt-4 border-t pt-3"><Link href={`/super-admin/subscriptions/${orgId}/billing-log`} className="text-sm font-semibold text-teal-700 hover:underline">Subscription &amp; billing history</Link></div>}
                        </section>

                        <details className="rounded-xl border border-slate-200 bg-white">
                          <summary className="cursor-pointer px-5 py-4 text-sm font-semibold text-slate-700">
                            Advanced account controls{' '}
                            <span className="ml-2 font-normal text-slate-500">
                              Custom price, setup fees and account status
                            </span>
                          </summary>
                          <div className="grid grid-cols-1 gap-5 border-t border-slate-100 p-5 md:grid-cols-2 xl:grid-cols-3">
                            {/* Override Pricing */}
                            <div>
                              <p className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                                <CreditCard className="h-3 w-3" /> Override Pricing
                                {sub.isPriceLockedForever && (
                                  <span className="ml-auto rounded-full bg-violet-100 px-1.5 py-0.5 text-[9px] font-bold text-violet-700">
                                    LOCKED
                                  </span>
                                )}
                              </p>
                              {/* Active agreement info */}
                              {sub.customPricePerEmployee !== null && sub.customPriceExpiresAt && (
                                <div className="mb-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2">
                                  <p className="text-[11px] font-medium text-amber-800">
                                    Rs. {sub.customPricePerEmployee}/emp until{' '}
                                    {new Date(sub.customPriceExpiresAt).toLocaleDateString(
                                      'en-GB',
                                      {
                                        day: 'numeric',
                                        month: 'short',
                                        year: 'numeric',
                                      },
                                    )}
                                  </p>
                                  <p className="mt-0.5 text-[10px] text-amber-600">
                                    Reverts to Rs. {sub.plan.pricePerEmployee}/emp on expiry
                                  </p>
                                </div>
                              )}
                              <div className="space-y-2">
                                <div className="relative">
                                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                                    Rs.
                                  </span>
                                  <input
                                    type="number"
                                    placeholder={String(effectivePrice)}
                                    value={priceInput[orgId] ?? ''}
                                    onChange={(e) =>
                                      setPriceInput((p) => ({ ...p, [orgId]: e.target.value }))
                                    }
                                    className="w-full rounded-lg border border-slate-200 py-2 pl-8 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-slate-200"
                                  />
                                </div>
                                <div>
                                  <p className="mb-1 text-xs text-slate-600">
                                    Expiry date (optional)
                                  </p>
                                  <input
                                    type="date"
                                    value={priceExpiry[orgId] ?? ''}
                                    min={new Date().toISOString().split('T')[0]}
                                    onChange={(e) =>
                                      setPriceExpiry((p) => ({ ...p, [orgId]: e.target.value }))
                                    }
                                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-slate-200"
                                  />
                                </div>
                                <button
                                  disabled={
                                    !!actionLoading ||
                                    priceInput[orgId] === undefined ||
                                    priceInput[orgId]?.trim() === ''
                                  }
                                  onClick={() =>
                                    doAction(
                                      orgId,
                                      'patch',
                                      'override-pricing',
                                      {
                                        customPricePerEmployee: priceInput[orgId]
                                          ? Number(priceInput[orgId])
                                          : null,
                                        customPriceExpiresAt: priceExpiry[orgId]
                                          ? new Date(priceExpiry[orgId]).toISOString()
                                          : null,
                                      },
                                      'Pricing updated',
                                    )
                                  }
                                  className="ax-primary w-full rounded-lg py-2 text-xs font-medium text-white transition-colors disabled:opacity-50"
                                >
                                  {actionLoading === orgId + 'override-pricing'
                                    ? 'Saving...'
                                    : 'Set Price'}
                                </button>
                              </div>
                            </div>

                            {/* Waive Setup Fee */}
                            <div>
                              <p className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                                <Banknote className="h-3 w-3" /> Waive Setup Fee
                                {sub.setupFeeWaived && (
                                  <span className="ml-auto rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700">
                                    WAIVED
                                  </span>
                                )}
                              </p>
                              {sub.setupFeeWaived ? (
                                <div className="space-y-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5">
                                  <p className="text-[11px] font-medium text-emerald-700">
                                    Setup fee has been waived
                                  </p>
                                  {sub.setupFeeWaivedNote && (
                                    <p className="text-[11px] italic text-emerald-600">
                                      "{sub.setupFeeWaivedNote}"
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  <input
                                    type="text"
                                    placeholder="Reason for waiving..."
                                    value={waiveReason[orgId] ?? ''}
                                    onChange={(e) =>
                                      setWaiveReason((p) => ({ ...p, [orgId]: e.target.value }))
                                    }
                                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-slate-200"
                                  />
                                  <button
                                    disabled={!!actionLoading || !waiveReason[orgId]?.trim()}
                                    onClick={() =>
                                      doAction(
                                        orgId,
                                        'patch',
                                        'waive-setup-fee',
                                        { reason: waiveReason[orgId] },
                                        'Setup fee waived',
                                      )
                                    }
                                    className="w-full rounded-lg border border-emerald-200 py-2 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-50 disabled:opacity-50"
                                  >
                                    {actionLoading === orgId + 'waive-setup-fee'
                                      ? 'Waiving...'
                                      : 'Waive Setup Fee'}
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* Status Control */}
                            <div>
                              <p className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                                <AlertTriangle className="h-3 w-3" /> Status Control
                              </p>
                              {sub.status !== 'SUSPENDED' ? (
                                <div className="space-y-2">
                                  <input
                                    type="text"
                                    placeholder="Reason for suspension..."
                                    value={suspendReason[orgId] ?? ''}
                                    onChange={(e) =>
                                      setSuspendReason((p) => ({ ...p, [orgId]: e.target.value }))
                                    }
                                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-slate-200"
                                  />
                                  <button
                                    disabled={!!actionLoading || !suspendReason[orgId]?.trim()}
                                    onClick={() =>
                                      doAction(
                                        orgId,
                                        'patch',
                                        'suspend',
                                        { reason: suspendReason[orgId] },
                                        'Subscription suspended',
                                      )
                                    }
                                    className="w-full rounded-lg border border-rose-200 py-2 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50"
                                  >
                                    {actionLoading === orgId + 'suspend'
                                      ? 'Suspending...'
                                      : 'Suspend Subscription'}
                                  </button>
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  <button
                                    disabled={!!actionLoading}
                                    onClick={() =>
                                      doAction(
                                        orgId,
                                        'patch',
                                        'reactivate',
                                        {},
                                        'Subscription reactivated',
                                      )
                                    }
                                    className="w-full rounded-lg border border-emerald-200 py-2 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-50 disabled:opacity-50"
                                  >
                                    {actionLoading === orgId + 'reactivate'
                                      ? 'Reactivating...'
                                      : 'Reactivate Subscription'}
                                  </button>
                                  <button
                                    disabled={!!actionLoading}
                                    onClick={() =>
                                      doAction(
                                        orgId,
                                        'patch',
                                        'mark-expired',
                                        {
                                          reason:
                                            suspendReason[orgId]?.trim() ||
                                            'Manually expired by super admin',
                                        },
                                        'Marked as expired',
                                      )
                                    }
                                    className="w-full rounded-lg border border-slate-300 py-2 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700 disabled:opacity-50"
                                  >
                                    {actionLoading === orgId + 'mark-expired'
                                      ? 'Expiring...'
                                      : 'Mark as Expired'}
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </details>

                        {/* Advanced: customer-specific feature overrides */}
                        <details className="rounded-lg border border-slate-200 p-3">
                          <summary className="mb-3 flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-slate-700">
                            <ToggleRight className="h-3 w-3" /> Advanced: customer-specific feature
                            overrides
                            <span className="ml-2 text-[10px] font-normal normal-case tracking-normal text-slate-400">
                              Click to cycle: Plan Default → Force On → Force Off
                            </span>
                          </summary>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
                            {FEATURE_KEYS.map((f) => {
                              const overrideKey = ('override' +
                                f.key.charAt(0).toUpperCase() +
                                f.key.slice(1)) as keyof OrgSub
                              const overrideVal = (sub as any)[overrideKey] as boolean | null
                              const planVal = (sub.plan as any)[f.key] as boolean | undefined
                              const effectiveVal =
                                overrideVal !== null && overrideVal !== undefined
                                  ? overrideVal
                                  : !!planVal
                              const isOverridden = overrideVal !== null && overrideVal !== undefined
                              return (
                                <button
                                  key={f.key}
                                  onClick={() =>
                                    toggleOverride(orgId, f.key, overrideVal ?? null, !!planVal)
                                  }
                                  disabled={overrideLoading === orgId + f.key}
                                  className={`flex flex-col items-start gap-1 rounded-lg border px-2.5 py-2 text-[11px] transition-colors ${
                                    isOverridden
                                      ? effectiveVal
                                        ? 'border-emerald-200 bg-emerald-50'
                                        : 'border-rose-200 bg-rose-50'
                                      : 'border-slate-200 bg-white hover:bg-slate-50'
                                  }`}
                                >
                                  <div className="flex w-full items-center gap-1.5">
                                    <span
                                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${effectiveVal ? 'bg-emerald-500' : 'bg-slate-300'}`}
                                    />
                                    {isOverridden && (
                                      <span
                                        className={`ml-auto text-[9px] font-bold ${effectiveVal ? 'text-emerald-600' : 'text-rose-600'}`}
                                      >
                                        {effectiveVal ? 'ON' : 'OFF'}
                                      </span>
                                    )}
                                  </div>
                                  <span
                                    className={`leading-tight ${isOverridden ? 'font-semibold text-slate-900' : 'text-slate-500'}`}
                                  >
                                    {f.label}
                                  </span>
                                </button>
                              )
                            })}
                          </div>
                        </details>

                        <details className="rounded-xl border border-slate-200 bg-white">
                          <summary className="cursor-pointer px-5 py-4 text-sm font-semibold">
                            Admin notes
                          </summary>
                          <div className="border-t border-slate-100 p-5">
                            <p className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                              <StickyNote className="h-3 w-3" /> Admin Notes
                            </p>
                            <div className="mb-3 flex gap-2">
                              <input
                                type="text"
                                placeholder="Add a note..."
                                value={noteInput[orgId] ?? ''}
                                onChange={(e) =>
                                  setNoteInput((p) => ({ ...p, [orgId]: e.target.value }))
                                }
                                className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-slate-200"
                              />
                              <button
                                disabled={!!actionLoading || !noteInput[orgId]?.trim()}
                                onClick={async () => {
                                  const ok = await doAction(
                                    orgId,
                                    'post',
                                    'notes',
                                    { note: noteInput[orgId] },
                                    'Note added',
                                  )
                                  if (ok) setNoteInput((p) => ({ ...p, [orgId]: '' }))
                                }}
                                className="ax-primary rounded-lg px-3 py-2 text-xs font-medium text-white transition-colors disabled:opacity-50"
                              >
                                {actionLoading === orgId + 'notes' ? '...' : 'Add'}
                              </button>
                            </div>
                            {sub.adminNotes.length > 0 && (
                              <div className="space-y-1.5">
                                {sub.adminNotes.slice(0, 3).map((n, i) => (
                                  <div
                                    key={i}
                                    className="flex items-start justify-between border-b border-slate-100 py-1.5 last:border-0"
                                  >
                                    <p className="text-xs text-slate-600">{n.note}</p>
                                    <span className="ml-3 shrink-0 text-xs text-slate-600">
                                      {new Date(n.createdAt).toLocaleDateString()}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </details>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
            {pagination && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-4 text-sm text-slate-600">
                <span>
                  Showing {(pagination.page - 1) * pagination.limit + 1}–
                  {Math.min(pagination.page * pagination.limit, pagination.total)} of{' '}
                  {pagination.total}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    disabled={page <= 1 || loading}
                    onClick={() => {
                      setExpandedId(null)
                      setPage((p) => p - 1)
                    }}
                    className="rounded-lg border px-4 py-2 hover:bg-teal-50 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span>
                    Page {page} of {pagination.pages}
                  </span>
                  <button
                    disabled={page >= pagination.pages || loading}
                    onClick={() => {
                      setExpandedId(null)
                      setPage((p) => p + 1)
                    }}
                    className="rounded-lg border px-4 py-2 hover:bg-teal-50 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      {paymentOrg && (
        <RecordSubscriptionPayment
          orgId={paymentOrg.id}
          orgName={paymentOrg.name}
          purpose={paymentOrg.purpose}
          onClose={() => setPaymentOrg(null)}
          onRecorded={(message) => {
            flash(message)
            void loadSubs()
          }}
        />
      )}
    </div>
  )
}
