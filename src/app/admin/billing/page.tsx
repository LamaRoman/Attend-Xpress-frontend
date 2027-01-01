'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { api } from '@/lib/api'
import AdminLayout from '@/components/AdminLayout'
import RoleGuard from '@/components/RoleGuard'
import { useAuth } from '@/contexts/auth-context'
import { subscriptionStatus, type SubLike } from '@/lib/subscription-status'
import { annualMonths, money, shortDate, MONTHLY_PACKAGES } from '@/lib/billing-display'
import { Check, ArrowRight, Receipt, RefreshCw, Minus } from 'lucide-react'

type Plan = {
  id: string
  tier: string
  displayName: string
  pricePerEmployee: number | string
  annualFreeMonths?: number | null
  annualDiscountPercent?: number
  maxEmployees?: number | null
  [feature: string]: unknown
}
type Subscription = SubLike & {
  plan: Plan
  currentEmployeeCount: number
  effectivePricePerEmployee: string
  effectiveAnnualBillableMonths: string
  effectiveMaxEmployees: number | null
}
type BillingItem = {
  id: string
  label: string
  amount: string | null
  createdAt: string
  paymentReference?: string
  periodStart?: string
  periodEnd?: string
}
const summary: Record<string, string[]> = {
  BASIC: [
    'Employees & static QR attendance',
    'Attendance corrections and audit',
    'Daily, weekly and monthly reports',
    'Working days & holidays',
  ],
  STANDARD: [
    'Everything in Basic',
    'Rotating QR and leave management',
    'Payroll and approval workflow',
    'Payslips and bank exports',
  ],
  PRO: [
    'Everything in Standard',
    'Shift rosters and multiple branches',
    'Employee documents and onboarding',
  ],
}
const features = [
  ['featureStaticQR', 'Static QR'],
  ['featureRotatingQR', 'Rotating QR'],
  ['featureManualCorrection', 'Attendance corrections'],
  ['featureAuditLog', 'Audit log'],
  ['featureReports', 'Attendance reports'],
  ['featureHolidays', 'Holidays'],
  ['featureLeave', 'Leave'],
  ['featureFullPayroll', 'Payroll'],
  ['featurePayrollWorkflow', 'Payroll approval'],
  ['featureDownloadPayslips', 'Payslip downloads'],
  ['featureRoster', 'Roster scheduling'],
  ['featureMultiBranch', 'Multiple branches'],
  ['featureOnboarding', 'Onboarding'],
  ['featureDocumentUpload', 'Documents'],
  ['featureNotifications', 'Notifications'],
  ['featureFileDownload', 'File downloads'],
  ['featureDownloadReports', 'Report exports'],
  ['featureDownloadAuditLog', 'Audit exports'],
  ['featureDownloadLeaveRecords', 'Leave exports'],
]
function Billing() {
  const { user } = useAuth()
  const [plans, setPlans] = useState<Plan[]>([])
  const [sub, setSub] = useState<Subscription | null>(null)
  const [history, setHistory] = useState<BillingItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  async function load() {
    setLoading(true)
    setError('')
    const [p, s, h] = await Promise.all([
      api.get('/api/v1/org-settings/plans'),
      api.get('/api/v1/org-settings/subscription'),
      api.get('/api/v1/org-settings/billing-history'),
    ])
    setPlans(
      Array.isArray(p.data)
        ? (p.data as Plan[]).filter((x) =>
            MONTHLY_PACKAGES.includes(x.tier as (typeof MONTHLY_PACKAGES)[number]),
          )
        : [],
    )
    setSub((s.data as Subscription) ?? null)
    setHistory(Array.isArray(h.data) ? (h.data as BillingItem[]) : [])
    setError(
      [p.error, s.error, h.error]
        .filter(Boolean)
        .map((x) => x!.message)
        .join(' · '),
    )
    setLoading(false)
  }
  useEffect(() => {
    if (user?.role === 'ORG_ADMIN') void load()
  }, [user?.id, user?.role])
  const status = subscriptionStatus(sub)
  return (
    <AdminLayout>
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Plans & billing</h1>
            <p className="mt-1 text-sm text-slate-500">
              Your subscription, packages and payment history.
            </p>
          </div>
          <button
            onClick={load}
            disabled={loading}
            aria-label="Refresh billing"
            className="rounded-lg border bg-white p-2.5 text-teal-700"
          >
            <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </header>
        {loading ? (
          <div role="status" className="rounded-xl border bg-white p-6">
            Loading billing…
          </div>
        ) : (
          <>
            {error && (
              <p
                role="alert"
                className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
              >
                {error}
              </p>
            )}
            {sub && (
              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-4 bg-[#0f5f59] p-6 text-white">
                  <div>
                    <p className="text-xs font-medium text-teal-100">Current subscription</p>
                    <div className="mt-1 flex flex-wrap items-center gap-3">
                      <h2 className="text-2xl font-bold">{sub.trialOverlayActive ? sub.trialOverlayPlan?.displayName : sub.plan?.displayName}</h2>
                      <span className="rounded-full bg-white/15 px-3 py-1 text-xs">
                        {status.label}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-teal-100">
                      {status.primaryLine ?? 'Review your current plan'}
                    </p>
                  </div>
                  {!sub.scheduledPaidAt && <Link
                    href="/admin/pay"
                    className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-3 text-sm font-semibold text-teal-800"
                  >
                    Review renewal
                    <ArrowRight className="h-4 w-4" />
                  </Link>}
                </div>
                {sub.trialOverlayActive && <div className="border-b border-teal-100 bg-teal-50 px-5 py-3 text-sm text-teal-900">
                  Temporary {sub.trialOverlayPlan?.displayName} trial until {shortDate(sub.trialOverlayEnd)}. Your underlying {sub.plan.displayName} subscription and existing renewal date ({shortDate(sub.nextBillingDate)}) are unchanged.
                </div>}
                {sub.scheduledPlan && <div className="border-b border-teal-100 bg-teal-50 px-5 py-3 text-sm text-teal-900"><strong>Next plan: {sub.scheduledPlan.displayName} · {sub.scheduledCycle==='ANNUAL'?'Annual':'Monthly'}</strong><p className="mt-1">{sub.scheduledPaidAt?'Payment confirmed. Starts':'Awaiting payment. Intended start'} {shortDate(sub.scheduledStart)}{sub.scheduledPaidAt&&sub.scheduledEnd?' · covered until '+shortDate(sub.scheduledEnd):''}.</p></div>}
                <dl className="grid grid-cols-2 gap-5 p-5 lg:grid-cols-4">
                  <div>
                    <dt className="text-xs text-slate-500">Active employees</dt>
                    <dd className="mt-1 font-semibold">
                      {sub.currentEmployeeCount ?? '—'}
                      {sub.effectiveMaxEmployees != null ? ' / ' + sub.effectiveMaxEmployees : ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Your monthly rate / employee</dt>
                    <dd className="mt-1 font-semibold">
                      {sub.effectivePricePerEmployee != null
                        ? money(sub.effectivePricePerEmployee)
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Billing cycle</dt>
                    <dd className="mt-1 font-semibold">
                      {sub.billingCycle === 'ANNUAL' ? 'Annual' : 'Monthly'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">
                      {sub.effectiveStatus === 'TRIALING' ? 'Trial ends' : 'Renewal / deadline'}
                    </dt>
                    <dd className="mt-1 font-semibold">
                      {shortDate(status.endDate ?? sub.nextBillingDate)}
                    </dd>
                  </div>
                </dl>
                {sub.operationalAccess === false && (
                  <p className="border-t bg-amber-50 p-4 text-sm text-amber-900">
                    {sub.historicalReadOnly?'You can view historical records, but cannot record changes until you renew.':'Workspace access is restricted. Contact support or review your renewal; your existing data is retained.'}
                  </p>
                )}
              </section>
            )}
            <section>
              <h2 className="mb-3 text-lg font-semibold">Available packages</h2>
              <div className="grid gap-4 md:grid-cols-3">
                {MONTHLY_PACKAGES.map((tier) => {
                  const plan = plans.find((p) => p.tier === tier)
                  if (!plan) return null
                  const active = (sub?.effectiveTier ?? sub?.plan?.tier) === tier
                  const months = annualMonths(plan)
                  return (
                    <article
                      key={tier}
                      className={`flex flex-col rounded-xl border bg-white p-5 ${active ? 'border-teal-600 ring-1 ring-teal-600' : 'border-slate-200'}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-lg font-semibold">{plan.displayName}</h3>
                        {active ? (
                          <span className="rounded-full bg-teal-50 px-2 py-1 text-xs font-medium text-teal-800">
                            Current
                          </span>
                        ) : sub?.scheduledPlan?.tier===tier ? <span className="rounded-full bg-teal-50 px-2 py-1 text-xs font-medium text-teal-800">{sub.scheduledPaidAt?'Next · paid':'Next · scheduled'}</span> : tier === 'STANDARD' ? (
                          <span className="rounded-full bg-teal-50 px-2 py-1 text-xs font-medium text-teal-800">
                            Recommended
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-4 text-3xl font-bold">{money(plan.pricePerEmployee)}</p>
                      <p className="text-xs text-slate-500">per active employee / month</p>
                      {months < 12 && (
                        <p className="mt-2 text-sm text-teal-800">
                          {money(Number(plan.pricePerEmployee) * months)} / employee / year
                          {plan.annualFreeMonths ? ` · ${plan.annualFreeMonths} months free` : ''}
                        </p>
                      )}
                      <ul className="my-5 flex-1 space-y-3 text-sm text-slate-600">
                        {summary[tier].map((x) => (
                          <li key={x} className="flex gap-2">
                            <Check className="h-4 w-4 shrink-0 text-teal-700" />
                            {x}
                          </li>
                        ))}
                      </ul>
                      {sub?.scheduledPaidAt && (active||sub.scheduledPlan?.tier===tier) ? <p className="rounded-lg border border-teal-100 bg-teal-50 py-2.5 text-center text-sm font-semibold text-teal-800">Next term already paid</p> : active ? (
                        <Link
                          href="/admin/pay"
                          className="ax-primary rounded-lg py-2.5 text-center text-sm font-semibold"
                        >
                          Review renewal
                        </Link>
                      ) : (
                        <a
                          href="https://www.zentaralabs.com"
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-lg border border-teal-200 py-2.5 text-center text-sm font-semibold text-teal-800 hover:bg-teal-50"
                        >
                          Ask about {plan.displayName}
                        </a>
                      )}
                    </article>
                  )
                })}
              </div>
              <p className="mt-3 text-xs text-slate-500">
                Prices shown are current list rates, before applicable tax. Your assigned rate and
                exact renewal quote are shown separately.
              </p>
            </section>
            {plans.length > 0 && (
              <details className="rounded-xl border bg-white">
                <summary className="cursor-pointer p-4 text-sm font-semibold">
                  Compare all package features
                </summary>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[440px] text-left text-sm">
                    <thead className="ax-table-heading bg-slate-50">
                      <tr>
                        <th className="p-3">Feature</th>
                        {plans.map((p) => (
                          <th key={p.id} className="p-3 text-center">
                            {p.displayName}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {features.map(([key, label]) => (
                        <tr key={key} className="border-t">
                          <td className="p-3">{label}</td>
                          {plans.map((p) => (
                            <td key={p.id} className="p-3 text-center">
                              {p[key] ? (
                                <Check
                                  aria-label="Included"
                                  className="mx-auto h-4 w-4 text-teal-700"
                                />
                              ) : (
                                <Minus
                                  aria-label="Not included"
                                  className="mx-auto h-4 w-4 text-slate-400"
                                />
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
                <Receipt className="h-5 w-5 text-teal-700" />
                Billing history
              </h2>
              <div className="divide-y rounded-xl border bg-white">
                {history.length ? (
                  history.map((b) => (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-4"
                    >
                      <div>
                        <p className="text-sm font-medium">{b.label}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {shortDate(b.createdAt)}
                          {b.paymentReference ? ' · Ref ' + b.paymentReference : ''}
                        </p>
                        {b.periodStart && b.periodEnd && (
                          <p className="mt-1 text-xs text-slate-500">
                            {shortDate(b.periodStart)} – {shortDate(b.periodEnd)}
                          </p>
                        )}
                      </div>
                      {b.amount != null && <b>{money(b.amount)}</b>}
                    </div>
                  ))
                ) : (
                  <p className="p-6 text-center text-sm text-slate-500">
                    No billing activity available.
                  </p>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </AdminLayout>
  )
}
export default function Page() {
  return (
    <RoleGuard allowedRoles={['ORG_ADMIN']}>
      <Billing />
    </RoleGuard>
  )
}
