'use client'
import Link from 'next/link'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/auth-context'
import { api } from '@/lib/api'
import {
  Shield,
  Building,
  Users,
  Plus,
  LogOut,
  CheckCircle,
  XCircle,
  AlertCircle,
  X,
  Trash2,
  ToggleRight,
  CreditCard,
  RefreshCw,
  ChevronDown,
  Activity,
  Zap,
  Search,
  CalendarCheck,
  UsersRound,
  Calculator,
  Briefcase,
  Banknote,
  Clock,
  RotateCcw,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
} from 'lucide-react'

interface Organization {
  id: string
  name: string
  email: string | null
  phone: string | null
  address: string | null
  isActive: boolean
  ssfEnabled: boolean
  citEnabled: boolean
  tdsEnabled: boolean
  calendarMode: 'NEPALI' | 'ENGLISH'
  language: 'NEPALI' | 'ENGLISH'
  createdAt: string
  planTier: 'FREE' | 'BASIC' | 'STANDARD' | 'PRO' | 'OPERATIONS'
  paidAt: string | null
  subscriptionStatus: string | null
  nextBillingDate: string | null
  currentPeriodEnd: string | null
  graceEndsAt: string | null
  subscriptionId: string | null
  scheduledDeleteAt: string | null
  inactivityNoticeAt: string | null
  stats: {
    totalUsers: number
    totalEmployees: number
    totalAdmins: number
    totalAttendanceRecords: number
    employeesWithPayroll: number
  }
}

interface InactiveOrg {
  id: string
  name: string
  email: string | null
  lastClockIn: string | null
  daysSinceLastActivity: number
  employeeCount: number
  scheduledDeleteAt: string | null
  inactivityNoticeAt: string | null
}

interface PlatformStats {
  totalOrganizations: number
  activeOrganizations: number
  totalUsers: number
  totalAttendanceRecords: number
  totalMasterHolidays?: number
  totalEmployees?: number
  totalAdmins?: number
}

interface CreateOrgForm {
  name: string
  email: string
  phone: string
  address: string
  adminEmail: string
  adminPassword: string
  adminFirstName: string
  adminLastName: string
}

// Org-level tax & policy toggles shown per org. QR + field-tracking
// capabilities moved to the plan grid (/super-admin/plans) 2026-06; they are
// no longer per-org Organization booleans.
const FEATURE_CONFIG = [
  { key: 'ssfEnabled', label: 'SSF', icon: Shield },
  { key: 'citEnabled', label: 'CIT', icon: Banknote },
  { key: 'tdsEnabled', label: 'Tax', icon: Calculator },
]

export default function SuperAdminPage() {
  const { user, isLoading } = useAuth()
  const router = useRouter()
  const [organizations, setOrganizations] = useState<Organization[]>([])
  const [stats, setStats] = useState<PlatformStats | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [activeTab, setActiveTab] = useState<'ALL' | 'BASIC' | 'STANDARD' | 'PRO' | 'LEGACY'>('ALL')
  const [paymentFilter, setPaymentFilter] = useState<'ALL' | 'PAID' | 'UNPAID'>('ALL')
  const [page, setPage] = useState(1)
  const [loaded, setLoaded] = useState(false)
  const [expandedOrg, setExpandedOrg] = useState<string | null>(null)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null)
  const [createForm, setCreateForm] = useState<CreateOrgForm>({
    name: '',
    email: '',
    phone: '',
    address: '',
    adminEmail: '',
    adminPassword: '',
    adminFirstName: '',
    adminLastName: '',
  })

  const loadData = useCallback(async () => {
    setLoading(true)
    const [orgsRes, statsRes] = await Promise.all([
      api.get('/api/v1/super-admin/organizations'),
      api.get('/api/v1/super-admin/stats'),
    ])
    if (orgsRes.data) {
      const d = orgsRes.data as Record<string, unknown>
      setOrganizations((d.organizations || []) as Organization[])
    }
    if (statsRes.data) {
      const d = statsRes.data as Record<string, unknown>
      const s = d.stats as Record<string, Record<string, number>>
      if (s) {
        const baseStats = {
          totalOrganizations: s.organizations?.total || 0,
          activeOrganizations: s.organizations?.active || 0,
          totalUsers: s.users?.total || 0,
          totalEmployees: s.users?.employees || 0,
          totalAdmins: s.users?.orgAdmins || 0,
          totalAttendanceRecords: s.attendance?.totalRecords || 0,
        }
        setStats(baseStats)
      }
    }
    if (orgsRes.error || statsRes.error) setError(orgsRes.error?.message || statsRes.error?.message || "Could not load platform data")
    else {setLastRefreshed(new Date());setLoaded(true)}
    setLoading(false)
  }, [])

  useEffect(() => {
    if (user) loadData()
  }, [user, loadData])
  const handleCreateOrg = async () => {
    if (
      !createForm.name ||
      !createForm.adminEmail ||
      !createForm.adminPassword ||
      !createForm.adminFirstName ||
      !createForm.adminLastName
    ) {
      setError('Please fill in all required fields')
      return
    }
    const pw = createForm.adminPassword
    if (pw.length < 8 || !/[A-Z]/.test(pw) || !/[a-z]/.test(pw) || !/[0-9]/.test(pw)) {
      setError('Password must be at least 8 characters with 1 uppercase, 1 lowercase, and 1 number')
      return
    }
    setLoading(true)
    setError('')
    const res = await api.post('/api/v1/super-admin/organizations', createForm)
    if (res.error) {
      setError(res.error.message)
    } else {
      setSuccess('Organization created successfully')
      setShowCreateModal(false)
      setCreateForm({
        name: '',
        email: '',
        phone: '',
        address: '',
        adminEmail: '',
        adminPassword: '',
        adminFirstName: '',
        adminLastName: '',
      })
      loadData()
      setTimeout(() => setSuccess(''), 3000)
    }
    setLoading(false)
  }

  const toggleOrgStatus = async (orgId: string) => {
    const res = await api.patch('/api/v1/super-admin/organizations/' + orgId + '/toggle-status')
    if (res.error) {
      setError(res.error.message)
    } else {
      loadData()
      setSuccess('Organization status updated')
      setTimeout(() => setSuccess(''), 3000)
    }
  }

  const toggleOrgFeature = async (orgId: string, field: string, current: boolean) => {
    const res = await api.patch(`/api/v1/super-admin/organizations/${orgId}`, { [field]: !current })
    if (res.error) {
      setError(res.error.message)
    } else {
      loadData()
      setSuccess('Feature updated')
      setTimeout(() => setSuccess(''), 3000)
    }
  }

  const paidCurrent = (org: Organization) => !!org.paidAt && org.subscriptionStatus === 'ACTIVE' && (!org.nextBillingDate || Date.parse(org.nextBillingDate)>(lastRefreshed?.getTime() ?? 0))

  const deleteOrg = async (orgId: string, orgName: string) => {
    if (!confirm('Schedule "' + orgName + '" for permanent deletion? It will be deleted in 24 hours. You can revive it before then.')) return
    const res = await api.delete('/api/v1/super-admin/organizations/' + orgId)
    if (res.error) {
      setError(res.error.message)
    } else {
      setSuccess('Organization scheduled for deletion in 24 hours')
      loadData()
      setTimeout(() => setSuccess(''), 3000)
    }
  }

  const reviveOrg = async (orgId: string) => {
    const res = await api.post('/api/v1/super-admin/organizations/' + orgId + '/revive')
    if (res.error) {
      setError(res.error.message)
    } else {
      setSuccess('Organization revived — deletion cancelled')
      loadData()
      setTimeout(() => setSuccess(''), 3000)
    }
  }

  const hardDeleteOrg = async (orgId: string, orgName: string) => {
    if (!confirm('PERMANENTLY delete "' + orgName + '" right now? This is irreversible. ALL data — including users, attendance, and payroll records — will be permanently destroyed.')) return
    const res = await api.post('/api/v1/super-admin/organizations/' + orgId + '/hard-delete')
    if (res.error) {
      setError(res.error.message)
    } else {
      setSuccess('Organization permanently deleted')
      loadData()
      setTimeout(() => setSuccess(''), 3000)
    }
  }

  const searchMatch = (org: Organization) =>
    org.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (org.email || '').toLowerCase().includes(searchTerm.toLowerCase())

  // Per-tier counts for tab headers (search-aware so headers reflect the list)
  const legacy = (org: Organization) => org.planTier === 'FREE' || org.planTier === 'OPERATIONS'
  const tierCounts = {
    ALL: organizations.filter(searchMatch).length,
    BASIC: organizations.filter(o => o.planTier === 'BASIC' && searchMatch(o)).length,
    STANDARD: organizations.filter(o => o.planTier === 'STANDARD' && searchMatch(o)).length,
    PRO: organizations.filter(o => o.planTier === 'PRO' && searchMatch(o)).length,
    LEGACY: organizations.filter(o => legacy(o) && searchMatch(o)).length,
  }

  const filteredOrgs = organizations.filter(org => {
    if (activeTab === 'LEGACY' ? !legacy(org) : activeTab !== 'ALL' && org.planTier !== activeTab) return false
    if (!searchMatch(org)) return false
    if (paymentFilter !== 'ALL') {
      if (org.planTier === 'FREE') return false
      const isPaid = paidCurrent(org)
      if (paymentFilter === 'PAID' && !isPaid) return false
      if (paymentFilter === 'UNPAID' && isPaid) return false
    }
    return true
  })

  const TIER_TABS = [
    { key: 'ALL', label: 'All' },
    { key: 'BASIC', label: 'Basic' },
    { key: 'STANDARD', label: 'Standard' },
    { key: 'PRO', label: 'Pro' },
    { key: 'LEGACY', label: 'Legacy' },
  ] as const

  const pageSize=10
  useEffect(()=>{setPage(1);setExpandedOrg(null)},[searchTerm,activeTab,paymentFilter])
  const pageCount=Math.max(1,Math.ceil(filteredOrgs.length/pageSize))
  const currentPage=Math.min(page,pageCount)
  const visibleOrgs=filteredOrgs.slice((currentPage-1)*pageSize,currentPage*pageSize)
  const lifecycle=(org:Organization):{label:string;tone:string}=>{
    if(org.planTier==='FREE')return{label:'Legacy free',tone:'bg-slate-100 text-slate-600'}
    switch(org.subscriptionStatus){
      case 'TRIALING':return {label:'Trial',tone:'bg-blue-50 text-blue-700'}
      case 'ACTIVE':return paidCurrent(org)?{label:'Paid',tone:'bg-emerald-50 text-emerald-800'}:{label:'Active · review',tone:'bg-amber-50 text-amber-800'}
      case 'GRACE_PERIOD':case 'PAST_DUE':return {label:'Grace / past due',tone:'bg-amber-50 text-amber-800'}
      case 'EXPIRED':case 'SUSPENDED':case 'CANCELLED':return{label:org.subscriptionStatus[0]+org.subscriptionStatus.slice(1).toLowerCase(),tone:'bg-rose-50 text-rose-700'}
      default:return{label:'Not assigned',tone:'bg-slate-100 text-slate-600'}
    }
  }
  const trialCount=organizations.filter(o=>o.subscriptionStatus==='TRIALING').length
  const reviewCount=organizations.filter(o=>['PAST_DUE','GRACE_PERIOD','EXPIRED','SUSPENDED'].includes(o.subscriptionStatus||'')).length
  const scheduledCount=organizations.filter(o=>!!o.scheduledDeleteAt).length
  const planBreakdown=TIER_TABS.filter(t=>t.key!=='ALL').map(t=>({...t,count:organizations.filter(o=>t.key==='LEGACY'?legacy(o):o.planTier===t.key).length}))
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-slate-800" />
      </div>
    )
  }
  if (!user) return null

  return (
    <div className="min-h-screen bg-[#f5f7fa]">
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div><p className="text-xs font-semibold uppercase tracking-wider text-teal-700">PLATFORM MANAGEMENT</p><h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">Platform overview</h1><p className="mt-1 text-sm text-slate-600">Manage organizations, packages and subscription access.</p></div>
          <div className="flex flex-wrap items-center gap-2"><button onClick={loadData} disabled={loading} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading?'animate-spin':''}`}/>Refresh</button><button onClick={()=>setShowCreateModal(true)} className="flex items-center gap-2 rounded-lg ax-primary px-4 py-2.5 text-sm font-semibold text-white"><Plus className="h-4 w-4"/>New organization</button></div>
        </header>
        {/* Alerts */}
        {error && (
          <div className="mb-5 flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
              <span className="text-xs font-medium text-rose-700">{error}</span>
            </div>
            <button onClick={() => setError('')}>
              <X className="h-3.5 w-3.5 text-rose-400" />
            </button>
          </div>
        )}
        {success && (
          <div className="mb-5 flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3">
            <CheckCircle className="h-4 w-4 shrink-0 text-emerald-500" />
            <span className="text-xs font-medium text-emerald-700">{success}</span>
          </div>
        )}

        <section className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Platform metrics">
          {[
            {label:'Organizations',value:stats?.totalOrganizations,icon:Building,tone:'bg-blue-50 text-blue-700',hint:'Registered organizations'},
            {label:'Active organizations',value:stats?.activeOrganizations,icon:Activity,tone:'bg-teal-50 text-teal-700',hint:'Enabled organizations'},
            {label:'Employees',value:stats?.totalEmployees,icon:UsersRound,tone:'bg-indigo-50 text-indigo-700',hint:'Across organizations'},
            {label:'Attendance records',value:stats?.totalAttendanceRecords,icon:CalendarCheck,tone:'bg-amber-50 text-amber-800',hint:'All-time attendance'}
          ].map(({label,value,icon:Icon,tone,hint})=><div key={label} className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:gap-3"><span className={`inline-flex shrink-0 rounded-lg p-2 ${tone}`}><Icon className="h-5 w-5"/></span><div className="min-w-0"><p className="text-sm font-semibold leading-5 text-slate-600">{label}</p><p className="mt-0.5 text-2xl font-semibold leading-8 tabular-nums text-slate-900">{value==null?'—':value.toLocaleString()}</p><p className="text-xs leading-5 text-slate-500">{hint}</p></div></div>)}
        </section>
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between gap-2"><div><h2 className="text-base font-semibold text-slate-900">Package distribution</h2><p className="mt-1 text-xs text-slate-500">Current organization plans</p></div><button onClick={()=>router.push('/super-admin/plans')} className="text-xs font-semibold text-teal-700 hover:underline">Manage plans <ArrowRight className="inline h-3.5 w-3.5"/></button></div>
            <div className="mt-4 space-y-3">{planBreakdown.filter(t=>t.key!=='LEGACY'||t.count>0).map((t,i)=><button key={t.key} onClick={()=>{setActiveTab(t.key);setPaymentFilter('ALL');setSearchTerm('')}} className="flex w-full items-center gap-3 text-left hover:text-teal-700"><span className="w-24 text-sm font-semibold text-slate-700">{t.label}</span><span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><span className={`block h-full rounded-full ${['bg-teal-400','bg-teal-600','bg-teal-800','bg-slate-400'][i]}`} style={{width:`${organizations.length?100*t.count/organizations.length:0}%`}}/></span><b className="w-5 text-right text-sm tabular-nums">{loaded?t.count:'—'}</b></button>)}</div>
          </section>
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between gap-2"><div><h2 className="text-base font-semibold text-slate-900">Operations watchlist</h2><p className="mt-1 text-xs text-slate-500">Subscription and account status</p></div><button onClick={()=>router.push('/super-admin/subscriptions')} className="text-xs font-semibold text-teal-700 hover:underline">Subscriptions <ArrowRight className="inline h-3.5 w-3.5"/></button></div><div className="mt-4 divide-y divide-slate-100">{[
            {label:'Organizations on trial',value:trialCount,icon:Clock,tone:'bg-blue-50 text-blue-700'},
            {label:'Subscription needs review',value:reviewCount,icon:AlertTriangle,tone:'bg-amber-50 text-amber-800'},
            {label:'Scheduled deletions',value:scheduledCount,icon:Trash2,tone:'bg-rose-50 text-rose-700'}
          ].map(o=><div key={o.label} className="flex items-center gap-3 py-2.5"><span className={`rounded-lg p-2 ${o.tone}`}><o.icon className="h-4 w-4"/></span><span className="flex-1 text-sm font-medium text-slate-700">{o.label}</span><span className="text-lg font-semibold tabular-nums text-slate-900">{loaded?o.value:'—'}</span></div>)}</div></section>
        </div>
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold text-slate-900">Organizations <span className="ml-1 text-sm font-medium text-slate-500">({filteredOrgs.length})</span></h2><p className="mt-1 text-xs text-slate-500">Search and open an organization to manage its account.</p></div><div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input type="search" value={searchTerm} onChange={e=>setSearchTerm(e.target.value)} placeholder="Search organizations..." className="w-64 max-w-full rounded-lg border border-slate-200 py-2.5 pl-9 pr-3 text-sm focus:ring-2 focus:ring-teal-200"/></div></div>
        {/* Tier tabs */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-1">
            {TIER_TABS.filter(t=>t.key!=='LEGACY'||organizations.some(legacy)).map((tab) => {
              const isActive = activeTab === tab.key
              return (
                <button
                  key={tab.key}
                  onClick={() => {
                    setActiveTab(tab.key)
                    setPaymentFilter('ALL')
                    setExpandedOrg(null)
                  }}
                  className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'border-teal-700 text-teal-800'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {tab.label}
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                      isActive ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {tierCounts[tab.key]}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Paid / Unpaid sub-filter — hidden for FREE (no payment concept) */}
          {(
            <div className="flex items-center gap-1 pb-2">
              {(['ALL', 'PAID', 'UNPAID'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setPaymentFilter(f)}
                  className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                    paymentFilter === f
                      ? f === 'PAID'
                        ? 'bg-emerald-100 text-emerald-700'
                        : f === 'UNPAID'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                  }`}
                >
                  {f === 'ALL' ? 'All payments' : f === 'PAID' ? 'Paid' : 'Not paid'}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <div>
          <div className="hidden grid-cols-12 gap-4 border-b bg-slate-50 px-5 py-3 text-sm font-semibold text-slate-600 lg:grid"><div className="col-span-4">Organization</div><div className="col-span-2">Plan</div><div className="col-span-2">Employees</div><div className="col-span-2">Subscription</div><div className="col-span-2">Account</div></div>
          <div className="divide-y divide-slate-100">
            {visibleOrgs.map(org=>{
              const isExpanded=expandedOrg===org.id
              const sub=lifecycle(org)
              return (<div key={org.id}>
                <button type="button" aria-expanded={isExpanded} onClick={()=>setExpandedOrg(isExpanded?null:org.id)} className="ax-row grid w-full grid-cols-2 items-center gap-x-4 gap-y-2 px-5 py-3 text-left lg:grid-cols-12 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600">
                  <div className="col-span-2 flex min-w-0 lg:col-span-4 items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-800"><Building className="h-4 w-4"/></span><div className="min-w-0"><p className="truncate text-base font-semibold text-slate-900">{org.name}</p><p className="truncate text-sm text-slate-600">{org.email||'—'}</p></div></div>
                  <div className="text-lg font-semibold leading-6 text-slate-800 lg:col-span-2"><p className="text-xs text-slate-500 lg:hidden">Package</p>{org.planTier==='FREE'?'Legacy Free':org.planTier==='OPERATIONS'?'Legacy Operations':org.planTier[0]+org.planTier.slice(1).toLowerCase()}</div>
                  <div className="lg:col-span-2"><p className="text-xs text-slate-500 lg:hidden">Employees</p><p className="text-sm font-semibold text-slate-900">{org.stats.totalEmployees}</p><p className="text-xs text-slate-500">{org.stats.totalAdmins} admin</p></div>
                  <div className="lg:col-span-2"><p className="text-xs text-slate-500 lg:hidden">Subscription</p><span className={`inline-flex rounded-full px-2 py-1 text-[11px] font-semibold ${sub.tone}`}>{sub.label}</span></div>
                  <div className="flex items-center justify-between lg:col-span-2 gap-2"><span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${org.scheduledDeleteAt?'bg-rose-50 text-rose-700':org.isActive?'bg-emerald-50 text-emerald-800':'bg-slate-100 text-slate-600'}`}>{org.scheduledDeleteAt?'Deleting':org.isActive?'Enabled':'Disabled'}</span><ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${isExpanded?'rotate-180':''}`}/></div>
                </button>
                  {/* Expanded panel */}
                  {isExpanded && (
                    <div className="border-t border-teal-100 bg-[#f4faf8] px-5 py-5">
                      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                        {/* Statistics */}
                        <div>
                          <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Statistics
                          </p>
                          <div className="space-y-2">
                            {[
                              { label: 'Total Users', value: org.stats.totalUsers },
                              { label: 'Org Admins', value: org.stats.totalAdmins },
                              { label: 'Employees', value: org.stats.totalEmployees },
                              {
                                label: 'Attendance Records',
                                value: org.stats.totalAttendanceRecords,
                              },
                            ].map((row) => (
                              <div
                                key={row.label}
                                className="flex items-center justify-between border-b border-slate-200 py-1.5 last:border-0"
                              >
                                <span className="text-xs text-slate-500">{row.label}</span>
                                <span className="text-xs font-semibold text-slate-900">
                                  {row.value.toLocaleString()}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Details */}
                        <div>
                          <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Details
                          </p>
                          <div className="space-y-2">
                            {[
                              {
                                label: 'Calendar',
                                value:
                                  org.calendarMode === 'NEPALI' ? 'Bikram Sambat' : 'Gregorian',
                              },
                              { label: 'Phone', value: org.phone || '—' },
                              { label: 'Address', value: org.address || '—' },
                            ].map((row) => (
                              <div
                                key={row.label}
                                className="flex items-center justify-between border-b border-slate-200 py-1.5 last:border-0"
                              >
                                <span className="text-xs text-slate-500">{row.label}</span>
                                <span className="max-w-36 truncate text-right text-xs font-medium text-slate-900">
                                  {row.value}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Features + Actions */}
                        <div>
                          <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Payroll settings
                          </p>
                          <details className="mb-4 space-y-2 rounded-lg border bg-white p-2"><summary className="cursor-pointer text-xs font-medium">Statutory deductions</summary>
                            {FEATURE_CONFIG.map((f) => {
                              const enabled = (org as unknown as Record<string, unknown>)[
                                f.key
                              ] as boolean
                              return (
                                <button
                                  key={f.key}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    toggleOrgFeature(org.id, f.key, enabled)
                                  }}
                                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${enabled ? 'border-slate-200 bg-white text-slate-900 hover:bg-slate-50' : 'border-slate-200 bg-white text-slate-400 hover:bg-slate-50'}`}
                                >
                                  <div className="flex items-center gap-2">
                                    <f.icon
                                      className={`h-3.5 w-3.5 ${enabled ? 'text-slate-700' : 'text-slate-300'}`}
                                    />
                                    {f.label}
                                  </div>
                                  <span
                                    className={`text-[10px] font-bold ${enabled ? 'text-emerald-600' : 'text-slate-400'}`}
                                  >
                                    {enabled ? 'ON' : 'OFF'}
                                  </span>
                                </button>
                              )
                            })}
                          </details>

                          <div className="mb-3 rounded-lg border border-slate-200 bg-white px-3 py-3">
                            <div className="flex items-center gap-2 text-sm font-semibold"><CreditCard className="h-4 w-4 text-teal-700"/> Subscription</div>
                            <p className="mt-1 text-sm text-slate-600">{lifecycle(org).label}{org.nextBillingDate ? ' · Renewal ' + new Date(org.nextBillingDate).toLocaleDateString('en-GB',{timeZone:'Asia/Kathmandu'}) : ''}</p>
                            <Link href={`/super-admin/subscriptions?organization=${encodeURIComponent(org.id)}&name=${encodeURIComponent(org.name)}`} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-teal-700 hover:underline">Manage subscription <ArrowRight className="h-3.5 w-3.5"/></Link>
                          </div>
                          {/* Deletion status banner */}
                          {org.scheduledDeleteAt && (
                            <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2">
                              <div className="flex items-center gap-1.5 text-xs font-medium text-rose-700">
                                <Clock className="h-3.5 w-3.5" />
                                Scheduled for deletion
                              </div>
                              <p className="mt-1 text-[11px] text-rose-600">
                                Will be permanently deleted on{' '}
                                {new Date(org.scheduledDeleteAt).toLocaleString('en-US', {
                                  month: 'short', day: 'numeric', year: 'numeric',
                                  hour: '2-digit', minute: '2-digit',
                                })}
                              </p>
                            </div>
                          )}
                          {org.inactivityNoticeAt && !org.scheduledDeleteAt && <p className="mb-3 rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">Previously inactive. Customer data is retained; inactivity does not schedule deletion.</p>}

                          <details className="rounded-lg border border-slate-200 bg-white p-3"><summary className="cursor-pointer text-sm font-semibold text-slate-700">Account status &amp; deletion</summary><div className="mt-3 flex flex-wrap gap-2">
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                toggleOrgStatus(org.id)
                              }}
                              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${org.isActive ? 'border-rose-200 text-rose-700 hover:bg-rose-50' : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'}`}
                            >
                              {org.isActive ? (
                                <XCircle className="h-3.5 w-3.5" />
                              ) : (
                                <CheckCircle className="h-3.5 w-3.5" />
                              )}
                              {org.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                            {org.scheduledDeleteAt ? (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  reviveOrg(org.id)
                                }}
                                className="flex items-center gap-1.5 rounded-lg border border-emerald-200 px-3 py-2 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-50"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Revive
                              </button>
                            ) : (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  deleteOrg(org.id, org.name)
                                }}
                                className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50"
                                title="Schedule 24h deletion"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                hardDeleteOrg(org.id, org.name)
                              }}
                              className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 transition-colors hover:bg-rose-100"
                              title="Delete immediately"
                            >
                              <AlertTriangle className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          </details>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}

            {loaded && filteredOrgs.length === 0 && (
              <div className="px-5 py-16 text-center">
                <Building className="mx-auto mb-3 h-8 w-8 text-slate-300" />
                <p className="mb-1 text-sm font-medium text-slate-900">No organizations found</p>
                <p className="mb-4 text-xs text-slate-500">
                  Try adjusting your search or create a new organization
                </p>
                <button
                  onClick={() => setShowCreateModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg ax-primary px-4 py-2 text-xs font-medium text-white transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Organization
                </button>
              </div>
            )}
          </div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500"><span>{filteredOrgs.length?`Showing ${(currentPage-1)*pageSize+1}–${Math.min(currentPage*pageSize,filteredOrgs.length)} of ${filteredOrgs.length}`:'No organizations match'}</span><div className="flex items-center gap-2"><button aria-label="Previous page" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)} className="rounded border p-1.5 disabled:opacity-30"><ChevronLeft className="h-4 w-4"/></button><span>Page {currentPage} of {pageCount}</span><button aria-label="Next page" disabled={currentPage>=pageCount} onClick={()=>setPage(currentPage+1)} className="rounded border p-1.5 disabled:opacity-30"><ChevronRight className="h-4 w-4"/></button></div></div>
        </section>
      </div>

      {/* Create Org Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Create Organization</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Add a new organization to the platform
                </p>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1.5 transition-colors hover:bg-slate-100"
              >
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>

            <div className="max-h-[70vh] space-y-5 overflow-y-auto p-6">
              <div>
                <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Organization Details
                </p>
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={createForm.name}
                      onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                      placeholder="Acme Corporation"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">Email</label>
                      <input
                        type="email"
                        value={createForm.email}
                        onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                        placeholder="info@company.com"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">Phone</label>
                      <input
                        type="text"
                        value={createForm.phone}
                        onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                        placeholder="+977 1 2345678"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Address</label>
                    <input
                      type="text"
                      value={createForm.address}
                      onChange={(e) => setCreateForm({ ...createForm, address: e.target.value })}
                      placeholder="Kathmandu, Nepal"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                    />
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-5">
                <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Admin Account
                </p>
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        First Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={createForm.adminFirstName}
                        onChange={(e) =>
                          setCreateForm({ ...createForm, adminFirstName: e.target.value })
                        }
                        placeholder="John"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Last Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={createForm.adminLastName}
                        onChange={(e) =>
                          setCreateForm({ ...createForm, adminLastName: e.target.value })
                        }
                        placeholder="Doe"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Admin Email <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="email"
                      value={createForm.adminEmail}
                      onChange={(e) => setCreateForm({ ...createForm, adminEmail: e.target.value })}
                      placeholder="admin@company.com"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Password <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="password"
                      value={createForm.adminPassword}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, adminPassword: e.target.value })
                      }
                      placeholder="••••••••"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                    />
                    {createForm.adminPassword && (
                      <div className="mt-2 space-y-1">
                        {[
                          {
                            test: createForm.adminPassword.length >= 8,
                            label: 'At least 8 characters',
                          },
                          {
                            test: /[A-Z]/.test(createForm.adminPassword),
                            label: 'One uppercase letter',
                          },
                          {
                            test: /[a-z]/.test(createForm.adminPassword),
                            label: 'One lowercase letter',
                          },
                          { test: /[0-9]/.test(createForm.adminPassword), label: 'One number' },
                          {
                            test: /[^A-Za-z0-9]/.test(createForm.adminPassword),
                            label: 'One special character',
                          },
                        ].map((rule) => (
                          <div key={rule.label} className="flex items-center gap-1.5">
                            {rule.test ? (
                              <CheckCircle className="h-3 w-3 text-emerald-500" />
                            ) : (
                              <XCircle className="h-3 w-3 text-slate-300" />
                            )}
                            <span
                              className={`text-[11px] ${rule.test ? 'text-emerald-600' : 'text-slate-400'}`}
                            >
                              {rule.label}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    {!createForm.adminPassword && (
                      <p className="mt-1 text-[10px] text-slate-400">
                        Min 8 characters, 1 uppercase, 1 lowercase, 1 number
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex gap-3 border-t border-slate-200 px-6 py-4">
              <button
                onClick={() => setShowCreateModal(false)}
                className="flex-1 rounded-lg border border-slate-200 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateOrg}
                disabled={loading}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg ax-primary py-2 text-xs font-medium text-white transition-colors disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Creating...
                  </>
                ) : (
                  'Create Organization'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
