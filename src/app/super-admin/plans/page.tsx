'use client'
import PageHeader from '@/components/PageHeader'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/auth-context'
import { api } from '@/lib/api'
import { Shield, Save, CheckCircle, AlertTriangle, ToggleLeft, ToggleRight } from 'lucide-react'

interface Plan {
  id: string
  tier: string
  displayName: string
  pricePerEmployee: number
  defaultSetupFee: number | null
  trialDaysMonthly: number
  gracePeriodDays: number
  annualDiscountPercent: number
  annualFreeMonths?: number|null
  maxEmployees: number | null
  isActive: boolean
  [key: string]: any
}

const PACKAGE_ORDER = ['BASIC', 'STANDARD', 'PRO']
const PACKAGE_SUMMARY: Record<string, string[]> = {
  BASIC: ['Static QR attendance', 'Corrections & audit', 'Daily, weekly & monthly reports', 'Working days & holidays'],
  STANDARD: ['Everything in Basic', 'Rotating QR & leave', 'Full payroll & approval', 'Payslips and bank exports'],
  PRO: ['Everything in Standard', 'Advanced shift rosters', 'Multiple branches', 'Employee documents'],
}
const isPackage = (tier: string) => PACKAGE_ORDER.includes(tier)

const FEATURE_GROUPS = [
  {
    label: 'Attendance',
    features: [
      { key: 'featureStaticQR', label: 'Static QR' },
      { key: 'featureRotatingQR', label: 'Rotating QR' },
    ],
  },
  {
    label: 'Core HR',
    features: [
      { key: 'featureLeave', label: 'Leave Management' },
      { key: 'featureFullPayroll', label: 'Basic Payroll (Settings, Generate, Records)' },
      { key: 'featureReports', label: 'Attendance Reports (Daily, Weekly, Monthly)' },
    ],
  },
  {
    label: 'Advanced Payroll',
    features: [
      {
        key: 'featurePayrollWorkflow',
        label: 'Payroll Workflow (Approve/Pay, Multi-Month, Annual)',
      },
    ],
  },
  {
    label: 'Scheduling',
    features: [
      { key: 'featureRoster', label: 'Roster Management' },
      { key: 'featureHolidays', label: 'Holiday Management' },
    ],
  },
  {
    label: 'Locations',
    features: [
      { key: 'featureMultiBranch', label: 'Multi-Branch' },
    ],
  },
  {
    label: 'Security & Tools',
    features: [
      { key: 'featureManualCorrection', label: 'Manual Attendance Correction' },
      { key: 'featureNotifications', label: 'Email Notifications' },
      { key: 'featureOnboarding', label: 'Employee Onboarding' },
      { key: 'featureAuditLog', label: 'Audit Log' },
      { key: 'featureDocumentUpload', label: 'Document Upload' },
    ],
  },
  {
    label: 'Downloads',
    features: [
      { key: 'featureFileDownload', label: 'File Downloads (Master Toggle)' },
      { key: 'featureDownloadReports', label: 'Download Reports CSV' },
      { key: 'featureDownloadPayslips', label: 'Download Payslip PDF' },
      { key: 'featureDownloadAuditLog', label: 'Download Audit Log' },
      { key: 'featureDownloadLeaveRecords', label: 'Download Leave Records' },
    ],
  },
]

export default function PlansPage() {
  const { user, isLoading } = useAuth()
  const router = useRouter()
  const [allPlans, setPlans] = useState<Plan[]>([])
  const [showLegacy, setShowLegacy] = useState(false)
  const [activating, setActivating] = useState('')
  const plans = allPlans.filter(p => showLegacy || isPackage(p.tier))
    .sort((a,b) => (PACKAGE_ORDER.indexOf(a.tier) + 1 || 4) - (PACKAGE_ORDER.indexOf(b.tier) + 1 || 4))
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState('')
  const [success, setSuccess] = useState('')
  const [error, setError] = useState('')
  const [changes, setChanges] = useState<Record<string, Record<string, boolean>>>({})
  const [priceInput, setPriceInput] = useState<Record<string, string>>({})
  const [priceSaving, setPriceSaving] = useState('')
  const [maxEmpInput, setMaxEmpInput] = useState<Record<string, string>>({})
  const [maxEmpSaving, setMaxEmpSaving] = useState('')
  const [setupFeeInput, setSetupFeeInput] = useState<Record<string, string>>({})
  const [setupFeeSaving, setSetupFeeSaving] = useState('')
  const [trialInput, setTrialInput] = useState<Record<string, string>>({})
  const [trialSaving, setTrialSaving] = useState('')
  const [graceInput, setGraceInput] = useState<Record<string, string>>({})
  const [graceSaving, setGraceSaving] = useState('')
  const [discountInput, setDiscountInput] = useState<Record<string, string>>({})
  const [discountSaving, setDiscountSaving] = useState('')

  useEffect(() => {
    if (!isLoading && (!user || user.role !== 'SUPER_ADMIN')) router.push('/login')
  }, [user, isLoading, router])

  useEffect(() => {
    if (user?.role === 'SUPER_ADMIN') loadPlans()
  }, [user])

  const loadPlans = async () => {
    setLoading(true)
    const res = await api.get('/api/v1/super-admin/plans')
    if (res.data) setPlans(res.data as Plan[])
    setLoading(false)
  }

  const showSuccess = (msg: string) => {
    setSuccess(msg)
    setTimeout(() => setSuccess(''), 3000)
  }
  const showError = (msg: string) => {
    setError(msg)
    setTimeout(() => setError(''), 4000)
  }

  const getVal = (tier: string, key: string): boolean => {
    if (changes[tier] && typeof changes[tier][key] === 'boolean') return changes[tier][key]
    const plan = plans.find((p) => p.tier === tier)
    return plan ? !!plan[key] : false
  }

  const toggle = (tier: string, key: string) => {
    const current = getVal(tier, key)
    setChanges((prev) => ({ ...prev, [tier]: { ...(prev[tier] || {}), [key]: !current } }))
  }

  const hasChanges = (tier: string) => changes[tier] && Object.keys(changes[tier]).length > 0

  const saveTier = async (tier: string) => {
    if (!changes[tier]) return
    setSaving(tier)
    const res = await api.patch('/api/v1/super-admin/plans/' + tier + '/features', changes[tier])
    setSaving('')
    if (res.error) {
      showError(res.error.message)
      return
    }
    showSuccess(tier + ' features updated')
    setChanges((prev) => {
      const n = { ...prev }
      delete n[tier]
      return n
    })
    loadPlans()
  }

  const savePrice = async (tier: string) => {
    const val = Number(priceInput[tier])
    if (!priceInput[tier] || isNaN(val) || val < 0) return
    setPriceSaving(tier)
    const res = await api.patch('/api/v1/super-admin/plans/' + tier + '/price', {
      pricePerEmployee: val,
    })
    setPriceSaving('')
    if (res.error) {
      showError(res.error.message)
      return
    }
    showSuccess(tier + ' price updated to Rs. ' + val)
    setPriceInput((prev) => {
      const n = { ...prev }
      delete n[tier]
      return n
    })
    loadPlans()
  }

  const activatePackage = async (tier: string) => {
    if (!window.confirm('Activate this package for future subscriptions at its saved price? Existing subscriptions will not change.')) return
    setActivating(tier)
    try {
      const res = await api.patch('/api/v1/super-admin/plans/' + tier + '/activate', {})
      if (res.error) { showError(res.error.message); return }
      showSuccess(tier + ' activated')
      loadPlans()
    } finally { setActivating('') }
  }

  const saveMaxEmployees = async (tier: string) => {
    const raw = maxEmpInput[tier]
    const val = raw === '' ? null : Number(raw)
    if (val !== null && (isNaN(val) || val < 1 || !Number.isInteger(val))) return
    setMaxEmpSaving(tier)
    const res = await api.patch('/api/v1/super-admin/plans/' + tier + '/max-employees', {
      maxEmployees: val,
    })
    setMaxEmpSaving('')
    if (res.error) {
      showError(res.error.message)
      return
    }
    showSuccess(tier + ' employee cap ' + (val === null ? 'set to unlimited' : 'set to ' + val))
    setMaxEmpInput((prev) => {
      const n = { ...prev }
      delete n[tier]
      return n
    })
    loadPlans()
  }

  const saveSetupFee = async (tier: string) => {
    const raw = setupFeeInput[tier]
    const val = raw === '' ? null : Number(raw)
    if (val !== null && (isNaN(val) || val < 0)) return
    setSetupFeeSaving(tier)
    const res = await api.patch('/api/v1/super-admin/plans/' + tier + '/setup-fee', {
      defaultSetupFee: val,
    })
    setSetupFeeSaving('')
    if (res.error) {
      showError(res.error.message)
      return
    }
    showSuccess(tier + ' setup fee ' + (val === null ? 'cleared' : 'updated to Rs. ' + val))
    setSetupFeeInput((prev) => {
      const n = { ...prev }
      delete n[tier]
      return n
    })
    loadPlans()
  }

  const saveTrialDays = async (tier: string) => {
    const val = parseInt(trialInput[tier])
    if (!trialInput[tier] || isNaN(val) || val < 0) return
    setTrialSaving(tier)
    const res = await api.patch('/api/v1/super-admin/plans/' + tier + '/trial-days', { days: val })
    setTrialSaving('')
    if (res.error) {
      showError(res.error.message)
      return
    }
    showSuccess(tier + ' trial period updated to ' + val + ' days')
    setTrialInput((prev) => {
      const n = { ...prev }
      delete n[tier]
      return n
    })
    loadPlans()
  }

  const saveGracePeriod = async (tier: string) => {
    const val = parseInt(graceInput[tier])
    if (!graceInput[tier] || isNaN(val) || val < 1) return
    setGraceSaving(tier)
    const res = await api.patch('/api/v1/super-admin/plans/' + tier + '/grace-period', {
      gracePeriodDays: val,
    })
    setGraceSaving('')
    if (res.error) {
      showError(res.error.message)
      return
    }
    showSuccess(tier + ' grace period updated to ' + val + ' days')
    setGraceInput((prev) => {
      const n = { ...prev }
      delete n[tier]
      return n
    })
    loadPlans()
  }

  const saveAnnualDiscount = async (tier: string) => {
    const val = Number(discountInput[tier])
    const commercial = isPackage(tier)
    if (discountInput[tier] === '' || discountInput[tier] === undefined || !Number.isInteger(val) || val < 0 || val > (commercial ? 11 : 100)) return
    setDiscountSaving(tier)
    const res = await api.patch('/api/v1/super-admin/plans/' + tier + (commercial ? '/annual-offer' : '/annual-discount'), commercial ? { freeMonths: val } : { annualDiscountPercent: val })
    setDiscountSaving('')
    if (res.error) {
      showError(res.error.message)
      return
    }
    showSuccess(tier + ' annual offer updated to ' + val + (commercial ? ' free months' : '%'))
    setDiscountInput((prev) => {
      const n = { ...prev }
      delete n[tier]
      return n
    })
    loadPlans()
  }

  if (isLoading || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-violet-600 border-t-transparent" />
      </div>
    )
  }

  // Plans come back ordered by price ascending (FREE → STANDARD → OPERATIONS).
  // Every plan renders as its own column, so the super admin toggles features
  // into each tier side by side. Grid template is built inline because the
  // column count is dynamic (Tailwind's JIT can't see runtime class strings).
  const gridTemplate = `minmax(0,1fr) ${plans.map(() => 'minmax(96px,1fr)').join(' ')}`

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-7xl space-y-5 px-4 py-7 sm:px-6 lg:px-8">
        <PageHeader eyebrow="Subscriptions & billing" title="Packages" description="Three simple packages. Manage monthly prices, trials and available features."/>
        {success && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            <CheckCircle className="h-4 w-4 shrink-0" />
            {success}
          </div>
        )}
        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          {PACKAGE_ORDER.map(tier => {
            const plan = allPlans.find(p => p.tier === tier)
            return (
              <section key={tier} className={'rounded-xl border bg-white p-6 ' + (tier === 'STANDARD' ? 'border-teal-400' : 'border-slate-200')}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xl font-semibold text-slate-900">{tier[0] + tier.slice(1).toLowerCase()}</h2>
                  {tier === 'STANDARD' && <span className="rounded-full bg-teal-50 px-2 py-1 text-[10px] text-teal-800">Recommended</span>}
                </div>
                <p className="mt-4 text-base font-semibold text-slate-800">
                  {!plan ? 'Migration pending' : Number(plan.pricePerEmployee) > 0 ? 'Rs. ' + plan.pricePerEmployee + ' / employee / month' : 'Price pending'}
                </p>
                <ul className="mt-5 space-y-3 text-sm text-slate-600">
                  {PACKAGE_SUMMARY[tier].map(item => <li key={item} className="flex gap-2"><CheckCircle className="h-4 w-4 shrink-0 text-emerald-500" />{item}</li>)}
                </ul>
                <p className={'mt-4 text-xs font-medium ' + (plan?.isActive ? 'text-emerald-700' : 'text-amber-700')}>{plan?.isActive ? 'Available' : 'Not available for new subscriptions'}</p>
                {plan && !plan.isActive && <button disabled={Number(plan.pricePerEmployee) <= 0 || activating === tier} onClick={() => activatePackage(tier)} className="mt-3 rounded-lg ax-primary px-3 py-2 text-xs text-white disabled:opacity-40">{activating === tier ? 'Activating…' : 'Activate package'}</button>}
              </section>
            )
          })}
        </div>
        <p className="text-xs text-slate-600">Packages have fixed features. Set customer-specific exceptions on the Subscriptions page.</p>
        <details className="rounded-xl border bg-white px-5 py-3"><summary className="cursor-pointer text-sm font-medium text-slate-600">Legacy packages (existing organizations only)</summary><label className="mt-3 flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={showLegacy} onChange={e => setShowLegacy(e.target.checked)} /> Show legacy Free and Operations settings</label></details>

        {/* Detailed feature comparison is optional; commercial presets are read-only. */}
        <details className="rounded-xl border border-slate-200 bg-white">
          <summary className="cursor-pointer px-5 py-4 text-sm font-medium text-slate-700">Detailed feature comparison</summary>
        <div className="overflow-x-auto">
          <div className="min-w-[520px]">
            <div
              className="ax-table-heading grid border-b border-slate-200 bg-slate-50 px-5 py-3"
              style={{ gridTemplateColumns: gridTemplate }}
            >
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Feature
              </span>
              {plans.map((plan) => (
                <div key={plan.tier} className="text-center">
                  <span className="text-xs font-semibold text-slate-900">{plan.displayName}</span>
                  <p className="text-[10px] text-slate-400">
                    {Number(plan.pricePerEmployee) > 0 ? `Rs. ${plan.pricePerEmployee}/emp` : isPackage(plan.tier) ? 'Price pending' : 'Free'}
                  </p>
                </div>
              ))}
            </div>
            {FEATURE_GROUPS.map((group, gi) => (
              <div key={gi}>
                <div className="border-b border-slate-100 bg-slate-50/50 px-5 py-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {group.label}
                  </span>
                </div>
                {group.features.map((f) => (
                  <div
                    key={f.key}
                    className="ax-row grid items-center border-b border-slate-100 px-5 py-3"
                    style={{ gridTemplateColumns: gridTemplate }}
                  >
                    <span className="text-sm text-slate-700">{f.label}</span>
                    {plans.map((plan) => {
                      const val = getVal(plan.tier, f.key)
                      const changed =
                        changes[plan.tier] && typeof changes[plan.tier][f.key] === 'boolean'
                      return (
                        <div key={plan.tier} className="flex justify-center">
                          <button disabled={isPackage(plan.tier)} title={isPackage(plan.tier) ? 'Fixed package feature' : 'Toggle legacy feature'} onClick={() => toggle(plan.tier, f.key)}>
                            {val ? (
                              <ToggleRight
                                className={
                                  'h-8 w-8 text-emerald-500 ' +
                                  (changed ? 'rounded ring-2 ring-amber-300' : '')
                                }
                              />
                            ) : (
                              <ToggleLeft
                                className={
                                  'h-8 w-8 text-slate-300 ' +
                                  (changed ? 'rounded ring-2 ring-amber-300' : '')
                                }
                              />
                            )}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

        </details>

        {/* Legacy per-plan feature save buttons */}
        <div className="flex flex-wrap items-center justify-end gap-3">
          {plans.some((p) => hasChanges(p.tier)) ? (
            plans
              .filter((p) => hasChanges(p.tier))
              .map((p) => (
                <button
                  key={p.tier}
                  onClick={() => saveTier(p.tier)}
                  disabled={saving === p.tier}
                  className="flex items-center gap-2 rounded-lg ax-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {saving === p.tier ? 'Saving...' : `Save ${p.displayName} Features`}
                </button>
              ))
          ) : (
            <span className="text-xs text-slate-400">No unsaved feature changes</span>
          )}
        </div>

        {/* Price per employee */}
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Monthly Price Per Employee
          </p>
          <p className="mb-4 text-[11px] text-slate-400">
            List price changes apply to future commercial subscriptions. Current customers retain their agreed rate.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((plan) => (
              <div key={plan.tier}>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  {plan.displayName} (Rs.)
                  <span className="ml-2 font-normal text-slate-400">
                    Current: Rs. {plan.pricePerEmployee}
                  </span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="0"
                    placeholder={String(plan.pricePerEmployee ?? 0)}
                    value={priceInput[plan.tier] ?? ''}
                    onChange={(e) => setPriceInput((p) => ({ ...p, [plan.tier]: e.target.value }))}
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                  />
                  <button
                    onClick={() => savePrice(plan.tier)}
                    disabled={!priceInput[plan.tier] || priceSaving === plan.tier}
                    className="rounded-lg ax-primary px-3 py-2 text-xs font-medium text-white disabled:opacity-40"
                  >
                    {priceSaving === plan.tier ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <details className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
          <summary className="cursor-pointer text-sm font-medium text-slate-700">Advanced billing settings</summary>
        {/* Employee cap per plan */}
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Employee Cap Per Plan
          </p>
          <p className="mb-4 text-[11px] text-slate-400">
            Maximum employees an org on this plan can have. Leave blank to save as unlimited.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((plan) => (
              <div key={plan.tier}>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  {plan.displayName}
                  <span className="ml-2 font-normal text-slate-400">
                    Current: {plan.maxEmployees == null ? 'Unlimited' : plan.maxEmployees}
                  </span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    placeholder={plan.maxEmployees == null ? 'Unlimited' : String(plan.maxEmployees)}
                    value={maxEmpInput[plan.tier] ?? ''}
                    onChange={(e) => setMaxEmpInput((p) => ({ ...p, [plan.tier]: e.target.value }))}
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                  />
                  <button
                    onClick={() => saveMaxEmployees(plan.tier)}
                    disabled={maxEmpInput[plan.tier] === undefined || maxEmpSaving === plan.tier}
                    className="rounded-lg ax-primary px-3 py-2 text-xs font-medium text-white disabled:opacity-40"
                  >
                    {maxEmpSaving === plan.tier ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Default setup fee */}
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Default Setup Fee
          </p>
          <p className="mb-4 text-[11px] text-slate-400">
            One-time fee on plan activation. Clear to remove. Individual orgs can have this waived
            from the Subscriptions page.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((plan) => (
              <div key={plan.tier}>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  {plan.displayName} (Rs.)
                  {plan.defaultSetupFee != null ? (
                    <span className="ml-2 font-normal text-slate-400">
                      Current: Rs. {plan.defaultSetupFee}
                    </span>
                  ) : (
                    <span className="ml-2 font-normal text-slate-400">Current: none</span>
                  )}
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="0"
                    placeholder={
                      plan.defaultSetupFee != null ? String(plan.defaultSetupFee) : 'No setup fee'
                    }
                    value={setupFeeInput[plan.tier] ?? ''}
                    onChange={(e) =>
                      setSetupFeeInput((p) => ({ ...p, [plan.tier]: e.target.value }))
                    }
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                  />
                  <button
                    onClick={() => saveSetupFee(plan.tier)}
                    disabled={setupFeeInput[plan.tier] === undefined || setupFeeSaving === plan.tier}
                    className="rounded-lg ax-primary px-3 py-2 text-xs font-medium text-white disabled:opacity-40"
                  >
                    {setupFeeSaving === plan.tier ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Trial period */}
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Trial Period (Days)
          </p>
          <p className="mb-4 text-[11px] text-slate-400">
            Days a new org can trial before billing starts. Set to 0 to disable. Trial is one-time
            per organization — orgs that have used their trial go straight to Active on
            reassignment.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((plan) => (
              <div key={plan.tier}>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  {plan.displayName}
                  <span className="ml-2 font-normal text-slate-400">
                    Current: {plan.trialDaysMonthly ?? 30} days
                  </span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder={String(plan.trialDaysMonthly ?? 30)}
                    value={trialInput[plan.tier] ?? ''}
                    onChange={(e) => setTrialInput((p) => ({ ...p, [plan.tier]: e.target.value }))}
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                  />
                  <button
                    onClick={() => saveTrialDays(plan.tier)}
                    disabled={!trialInput[plan.tier] || trialSaving === plan.tier}
                    className="rounded-lg ax-primary px-3 py-2 text-xs font-medium text-white disabled:opacity-40"
                  >
                    {trialSaving === plan.tier ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Grace period */}
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Grace Period (Days)
          </p>
          <p className="mb-4 text-[11px] text-slate-400">
            Days after trial ends before consequences apply. When the grace period expires, the
            subscription is Suspended until payment is made. Minimum: 1 day.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((plan) => (
              <div key={plan.tier}>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  {plan.displayName}
                  <span className="ml-2 font-normal text-slate-400">
                    Current: {plan.gracePeriodDays ?? 7} days
                  </span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    placeholder={String(plan.gracePeriodDays ?? 7)}
                    value={graceInput[plan.tier] ?? ''}
                    onChange={(e) => setGraceInput((p) => ({ ...p, [plan.tier]: e.target.value }))}
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                  />
                  <button
                    onClick={() => saveGracePeriod(plan.tier)}
                    disabled={!graceInput[plan.tier] || graceSaving === plan.tier}
                    className="rounded-lg ax-primary px-3 py-2 text-xs font-medium text-white disabled:opacity-40"
                  >
                    {graceSaving === plan.tier ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Annual discount */}
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Annual Billing Offer
          </p>
          <p className="mb-4 text-[11px] text-slate-400">
            Set exact free months for Basic, Standard and Pro. Existing negotiated terms are preserved. Legacy plans use percent discounts.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((plan) => (
              <div key={plan.tier}>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  {plan.displayName}
                  <span className="ml-2 font-normal text-slate-400">
                    Current: {isPackage(plan.tier) && plan.annualFreeMonths != null ? plan.annualFreeMonths + ' free months' : (plan.annualDiscountPercent ?? 0) + '%'}
                  </span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="0"
                    max={isPackage(plan.tier) ? 11 : 100}
                    step="1"
                    placeholder={isPackage(plan.tier) ? 'Free months (0–11)' : String(plan.annualDiscountPercent ?? 0)}
                    value={discountInput[plan.tier] ?? ''}
                    onChange={(e) =>
                      setDiscountInput((p) => ({ ...p, [plan.tier]: e.target.value }))
                    }
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                  />
                  <button
                    onClick={() => saveAnnualDiscount(plan.tier)}
                    disabled={discountInput[plan.tier] === undefined || discountSaving === plan.tier}
                    className="rounded-lg ax-primary px-3 py-2 text-xs font-medium text-white disabled:opacity-40"
                  >
                    {discountSaving === plan.tier ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
        </details>
      </div>
    </div>
  )
}
