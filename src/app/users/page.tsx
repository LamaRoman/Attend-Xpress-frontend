'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useDebounce } from '@/hooks/useDebounce'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useRouter } from 'next/navigation'
import NextLink from 'next/link'
import { useAuth } from '@/contexts/auth-context'
import { api } from '@/lib/api'
import AdminLayout from '@/components/AdminLayout'
import EmployeeDetailModal from '@/components/EmployeeDetailModal'
import BSDatePicker from '@/components/BSDatePicker'
import {
  FileText,
  Users,
  UserPlus,
  Search,
  Edit,
  UserMinus,
  Shield,
  UserCheck,
  CheckCircle,
  Save,
  Key,
  Mail,
  User,
  X,
  AlertCircle,
  RefreshCw,
  Link,
  Printer,
  Building2,
} from 'lucide-react'

interface UserData {
  id: string
  email: string
  firstName: string
  lastName: string
  employeeId: string
  role: string
  isActive: boolean
  status?: string
  createdAt: string
  shiftStartTime?: string | null
  shiftEndTime?: string | null
  workingDays?: string | null
  dateOfBirth?: string | null
  branchId?: string | null
}

interface Branch {
  id: string
  name: string
  isMain: boolean
  isActive: boolean
}

// ── PIN Reveal Modal ──────────────────────────────────────────
// ─────────────────────────────────────────────────────────────

export default function UsersPage() {
  const { user: currentUser, isLoading, language, features,historicalReadOnly } = useAuth()
  const router = useRouter()
  const isNp = language === 'NEPALI'

  const [users, setUsers] = useState<UserData[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'ORG_ADMIN' | 'BRANCH_ADMIN' | 'ORG_ACCOUNTANT' | 'EMPLOYEE'>('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [currentPage, setCurrentPage] = useState(1)
  const currentPageRef = useRef(1)
  const listRequestSequence = useRef(0)
  const [pageSize, setPageSize] = useState(10)
  const [total, setTotal] = useState(0)
  const summaryScope = currentUser && ['ORG_ADMIN', 'BRANCH_ADMIN'].includes(currentUser.role)
    ? [currentUser.id, currentUser.organizationId, currentUser.role, currentUser.branchId].join(':')
    : ''
  const summarySequence = useRef(0)
  const [summary, setSummary] = useState<{
    scope: string; total: number; employees: number; admins: number; accountants: number; active: number
  } | null>(null)
  const [summaryFailedScope, setSummaryFailedScope] = useState('')
  const debouncedSearch = useDebounce(searchTerm, 400)
  const [showModal, setShowModal] = useState(false)
  const [docUserId, setDocUserId] = useState<string | null>(null)
  const [editingUser, setEditingUser] = useState<UserData | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(false)
  const [listError, setListError] = useState('')
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null)
  const [empCap, setEmpCap] = useState<{ current: number; max: number | null } | null>(null)
  const [modalMode, setModalMode] = useState<'create' | 'existing'>('create')
  const [showRosterMenu, setShowRosterMenu] = useState(false)
  const [rosterIncludeTime, setRosterIncludeTime] = useState(false)
  const [rosterPeriod, setRosterPeriod] = useState<'weekly' | 'fortnightly' | 'monthly'>('weekly')

  const [formData, setFormData] = useState({
    email: '',
    password: '',
    firstName: '',
    lastName: '',
    panNumber: '',
    dateOfBirth: '',
    role: 'EMPLOYEE' as 'ORG_ADMIN' | 'BRANCH_ADMIN' | 'ORG_ACCOUNTANT' | 'EMPLOYEE',
    shiftStartTime: '',
    shiftEndTime: '',
    workingDays: '',
    branchId: '',
  })

  const [existingFormData, setExistingFormData] = useState({
    platformId: '',
    role: 'EMPLOYEE' as 'ORG_ADMIN' | 'BRANCH_ADMIN' | 'ORG_ACCOUNTANT' | 'EMPLOYEE',
    panNumber: '',
    shiftStartTime: '',
    shiftEndTime: '',
    workingDays: '',
    branchId: '',
  })

  // Org branches — used for the branch picker in create/edit and the column in
  // the user list. Sorted by backend so branches[0] is the org's Main Branch.
  const [branches, setBranches] = useState<Branch[]>([])
  const branchById = useMemo(
    () => Object.fromEntries(branches.map((b) => [b.id, b])) as Record<string, Branch>,
    [branches],
  )
  const mainBranchId = branches.find((b) => b.isMain)?.id ?? ''

  useEffect(() => {
    if (
      !isLoading &&
      (!currentUser || (currentUser.role !== 'ORG_ADMIN' && currentUser.role !== 'BRANCH_ADMIN'))
    )
      router.push('/login')
  }, [currentUser, isLoading, router])

  const isBranchAdmin = currentUser?.role === 'BRANCH_ADMIN'
  // Single-branch orgs (every org by default) shouldn't see multi-branch UI noise.
  // Mirrors the pattern in /admin/field-tracking.
  const isMultiBranch = branches.length > 1

  const loadUsers = useCallback(async (page: number) => {
    const request = ++listRequestSequence.current
    currentPageRef.current = page
    setCurrentPage(page)
    setLoading(true)
    setListError('')
    const q = new URLSearchParams({
      limit: String(pageSize),
      offset: String((page - 1) * pageSize),
      sortDir,
    })
    if (debouncedSearch) q.set('search', debouncedSearch)
    if (roleFilter !== 'ALL') q.set('role', roleFilter)
    if (statusFilter !== 'ALL') q.set('status', statusFilter)
    const res = await api.get('/api/v1/users?' + q)
    if (request !== listRequestSequence.current) return
    if (res.data) {
      const d = res.data as { users: UserData[]; total: number }
      setUsers(d.users.filter((u) => u.role !== 'SUPER_ADMIN'))
      setTotal(d.total)
      setLastRefreshed(new Date())
    } else {
      setUsers([])
      setTotal(0)
      setListError(res.error?.message ?? 'Could not load employees.')
    }
    setLoading(false)
    if (currentUser?.role === 'ORG_ADMIN') {
      const subRes = await api.get('/api/v1/org-settings/subscription')
      if (request !== listRequestSequence.current) return
      if (subRes.data) {
        const d = subRes.data as any
        setEmpCap({ current: d?.currentEmployeeCount || 0, max: d?.plan?.maxEmployees ?? null })
      }
    }
    const branchRes = await api.get('/api/v1/branches')
    if (request !== listRequestSequence.current) return
    if (!branchRes.error && Array.isArray(branchRes.data)) {
      setBranches(branchRes.data as Branch[])
    }
    setLoading(false)
  }, [currentUser, pageSize, debouncedSearch, roleFilter, statusFilter, sortDir])

  useEffect(() => {
    if (currentUser?.role === 'ORG_ADMIN' || currentUser?.role === 'BRANCH_ADMIN') loadUsers(1)
  }, [currentUser, loadUsers])

  // Count all members in the current authorized scope, independently of table filters
  // and pagination. Request only one row per count rather than downloading the directory.
  const loadSummary = useCallback(async () => {
    const request = ++summarySequence.current
    if (!summaryScope) return
    setSummary(null)
    setSummaryFailedScope('')
    const queries = ['', '&role=EMPLOYEE', '&role=ORG_ADMIN', '&role=BRANCH_ADMIN', '&role=ORG_ACCOUNTANT', '&status=ACTIVE']
    const responses = await Promise.all(queries.map(q => api.get('/api/v1/users?limit=1&offset=0' + q)))
    if (request !== summarySequence.current) return
    const counts = responses.map(res => (res.data as { total?: number } | undefined)?.total)
    if (counts.some(n => typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0)) {
      setSummaryFailedScope(summaryScope)
      return
    }
    const [total, employees, orgAdmins, branchAdmins, accountants, active] = counts as number[]
    if (employees + orgAdmins + branchAdmins + accountants !== total || active > total) {
      setSummaryFailedScope(summaryScope)
      return
    }
    setSummary({ scope: summaryScope, total, employees, admins: orgAdmins + branchAdmins, accountants, active })
  }, [summaryScope])

  useEffect(() => {
    void loadSummary()
    return () => { summarySequence.current++ }
  }, [loadSummary])

  const refreshDirectory = () => {
    void loadUsers(currentPageRef.current)
    void loadSummary()
  }
  const visibleSummary = summary?.scope === summaryScope ? summary : null
  const summaryMetrics = visibleSummary ? [
    { value: visibleSummary.total, label: isNp ? 'जम्मा सदस्य' : visibleSummary.total === 1 ? 'team member' : 'team members' },
    { value: visibleSummary.employees, label: isNp ? 'कर्मचारी' : visibleSummary.employees === 1 ? 'employee' : 'employees' },
    { value: visibleSummary.admins, label: isNp ? 'प्रशासक' : visibleSummary.admins === 1 ? 'admin' : 'admins' },
    ...(visibleSummary.accountants > 0 ? [{ value: visibleSummary.accountants, label: isNp ? 'लेखापाल' : visibleSummary.accountants === 1 ? 'accountant' : 'accountants' }] : []),
    { value: visibleSummary.active, label: isNp ? 'सक्रिय' : 'active' },
  ] : []

  // All filters are server-side; loadUsers is recreated when any filter changes → resets to page 1
  const totalPages = Math.ceil(total / pageSize)

  const openCreate = () => {
    setEditingUser(null)
    setModalMode('create')
    setFormData({
      email: '',
      password: '',
      firstName: '',
      lastName: '',
      role: 'EMPLOYEE',
      panNumber: '',
      dateOfBirth: '',
      shiftStartTime: '',
      shiftEndTime: '',
      workingDays: '',
      branchId: mainBranchId,
    })
    setExistingFormData({
      platformId: '',
      role: 'EMPLOYEE',
      panNumber: '',
      shiftStartTime: '',
      shiftEndTime: '',
      workingDays: '',
      branchId: mainBranchId,
    })
    setShowModal(true)
    setError('')
  }

  const openEdit = (u: UserData) => {
    setEditingUser(u)
    setModalMode('create')
    setFormData({
      email: u.email,
      password: '',
      firstName: u.firstName,
      lastName: u.lastName,
      role: u.role as any,
      panNumber: (u as any).panNumber || '',
      dateOfBirth: u.dateOfBirth ? new Date(u.dateOfBirth).toISOString().split('T')[0] : '',
      shiftStartTime: u.shiftStartTime || '',
      shiftEndTime: u.shiftEndTime || '',
      workingDays: u.workingDays || '',
      branchId: u.branchId || mainBranchId,
    })
    setShowModal(true)
    setError('')
  }

  const handleSubmit = async () => {
    setSaving(true)
    setError('')
    if (editingUser) {
      const updateData: any = {
        firstName: formData.firstName,
        lastName: formData.lastName,
        role: formData.role,
        panNumber: formData.panNumber || null,
        dateOfBirth: formData.dateOfBirth || null,
        shiftStartTime: formData.shiftStartTime || null,
        shiftEndTime: formData.shiftEndTime || null,
        workingDays: formData.workingDays || null,
      }
      if (formData.password) updateData.password = formData.password
      if (formData.branchId) updateData.branchId = formData.branchId
      const res = await api.put('/api/v1/users/' + editingUser.id, updateData)
      if (res.error) {
        const details = (res.error as any).details
        if (details && Array.isArray(details) && details.length > 0) {
          setError(details.map((d: any) => d.message).join(', '))
        } else {
          setError(res.error.message)
        }
      } else {
        setSuccess(isNp ? 'कर्मचारी अपडेट गरियो' : 'Employee updated')
        setShowModal(false)
        refreshDirectory()
        setTimeout(() => setSuccess(''), 3000)
      }
    } else {
      if (!formData.email) {
        setError(isNp ? 'इमेल आवश्यक छ' : 'Email is required')
        setSaving(false)
        return
      }
      if (!formData.firstName) {
        setError(isNp ? 'पहिलो नाम आवश्यक छ' : 'First name is required')
        setSaving(false)
        return
      }
      if (!formData.lastName) {
        setError(isNp ? 'थर आवश्यक छ' : 'Last name is required')
        setSaving(false)
        return
      }
      if (!formData.panNumber) {
        setError(isNp ? 'PAN नम्बर आवश्यक छ' : 'PAN number is required')
        setSaving(false)
        return
      }
      const { password: _pw, ...rest } = formData
      const createData: any = { ...rest }
      // branchId is optional; sending an empty string would fail backend UUID
      // validation, and omitting it lets backend default to org's Main Branch.
      if (!createData.branchId) delete createData.branchId
      const res = await api.post('/api/v1/users', createData)
      if (res.error) {
        // Show field-specific errors from backend if available
        const details = (res.error as any).details
        if (details && Array.isArray(details) && details.length > 0) {
          setError(details.map((d: any) => d.message).join(', '))
        } else {
          setError(res.error.message)
        }
      } else {
        setShowModal(false)
        refreshDirectory()
        setSuccess(isNp ? 'प्रयोगकर्ता सिर्जना गरियो' : 'User created')
        setTimeout(() => setSuccess(''), 3000)
      }
    }
    setSaving(false)
  }

  const handleAddExisting = async () => {
    setSaving(true)
    setError('')
    if (!existingFormData.platformId) {
      setError(isNp ? 'प्लेटफर्म ID आवश्यक छ' : 'Platform ID is required')
      setSaving(false)
      return
    }
    const existingPayload: any = { ...existingFormData }
    if (!existingPayload.branchId) delete existingPayload.branchId
    const res = await api.post('/api/v1/users/add-existing', existingPayload)
    if (res.error) {
      setError(res.error.message)
    } else {
      const result = res.data as any
      setShowModal(false)
      refreshDirectory()
      setSuccess(
        result?.reactivated
          ? isNp
            ? 'कर्मचारी पुन: सक्रिय गरियो'
            : 'Employee reactivated successfully'
          : isNp
            ? 'कर्मचारी संगठनमा थपियो'
            : 'Employee added to organization',
      )
      setTimeout(() => setSuccess(''), 3000)
    }
    setSaving(false)
  }

  const toggleStatus = async (u: UserData) => {
    const isActive = u.status === 'ACTIVE' || u.isActive
    if(!window.confirm(`${isActive?'Deactivate':'Activate'} ${u.firstName} ${u.lastName}?`)) return
    const res = await api.patch('/api/v1/users/' + u.id + '/status', { isActive: !isActive })
    if (res.error) {
      setError(res.error.message)
    } else {
      refreshDirectory()
    }
  }

  const removeUser = async (u: UserData) => {
    if (
      !confirm(
        (isNp ? 'संगठनबाट हटाउने' : 'Remove from organization: ') +
          u.firstName +
          ' ' +
          u.lastName +
          '?',
      )
    )
      return
    const res = await api.delete('/api/v1/users/' + u.id)
    if (res.error) {
      setError(res.error.message)
    } else {
      setSuccess(isNp ? 'संगठनबाट हटाइयो' : 'Removed from organization')
      refreshDirectory()
      setTimeout(() => setSuccess(''), 3000)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <div className="h-12 w-12 animate-spin rounded-full border-2 border-slate-100 border-t-slate-800" />
      </div>
    )
  }

  if (!currentUser) return null

  return (
    <AdminLayout>
      <div className="space-y-4">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              {isNp ? 'कर्मचारी व्यवस्थापन' : 'Employee management'}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {isNp ? 'कर्मचारी र प्रशासकहरू व्यवस्थापन' : 'Manage employees and administrators'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {lastRefreshed && (
              <span className="hidden text-xs text-slate-500 sm:inline">
                {isNp ? 'पछिल्लो अपडेट:' : 'Updated'}{' '}
                {lastRefreshed.toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </span>
            )}
            <button
              onClick={refreshDirectory}
              disabled={loading}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              {isNp ? 'रिफ्रेश' : 'Refresh'}
            </button>
          </div>
        </div>

        {/* Alerts */}
        {error && (
          <div className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 p-3.5">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 text-rose-500" />
              <span className="text-xs font-medium text-rose-700">{error}</span>
            </div>
            <button onClick={() => setError('')} className="text-rose-400 hover:text-rose-600">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {success && (
          <div className="flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5">
            <CheckCircle className="h-4 w-4 text-emerald-500" />
            <span className="text-xs font-medium text-emerald-700">{success}</span>
          </div>
        )}

        {empCap && empCap.max !== null && empCap.current >= empCap.max && (
          <div className="flex items-center gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5">
            <span className="text-xs font-medium text-amber-700">
              {isNp
                ? `कर्मचारी सीमा (${empCap.max}) पुगेको छ। थप कर्मचारी थप्न अपग्रेड गर्नुहोस्।`
                : `Employee limit (${empCap.max}) reached. Upgrade your plan to add more.`}
            </span>
            <a
              href="/admin/billing"
              className="ml-auto whitespace-nowrap text-xs font-semibold text-amber-800 hover:underline"
            >
              {isNp ? 'अपग्रेड' : 'Upgrade'}
            </a>
          </div>
        )}

        {/* Search + Filters */}
        <section className="min-w-0 rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 p-4">
          <div className="flex flex-wrap justify-between gap-3 md:items-center">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                {isNp ? 'कर्मचारी सूची' : 'Employee list'} <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-sm font-semibold text-slate-600">{loading||listError?'—':total}</span>
              </h2>
              <div aria-label={isNp ? 'कर्मचारी सारांश' : 'Employee summary'} aria-live="polite" className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-slate-600">
                {visibleSummary ? summaryMetrics.map((metric, index) => (
                  <span key={metric.label} className="inline-flex items-center gap-2.5 whitespace-nowrap">
                    {index > 0 && <span aria-hidden="true" className="text-slate-300">·</span>}
                    <span><strong className="font-semibold text-slate-900 tabular-nums">{metric.value}</strong> {metric.label}</span>
                  </span>
                )) : <span className="text-xs text-slate-500">{summaryFailedScope === summaryScope
                  ? (isNp ? 'सारांश उपलब्ध छैन। रिफ्रेश गर्नुहोस्।' : 'Summary unavailable. Refresh to retry.')
                  : (isNp ? 'सारांश लोड हुँदैछ…' : 'Loading employee summary…')}</span>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {empCap && empCap.max !== null && (
                <span
                  className={
                    'text-xs font-medium ' +
                    (empCap.current >= empCap.max
                      ? 'text-red-600'
                      : empCap.current >= empCap.max - 1
                        ? 'text-amber-600'
                        : 'text-slate-500')
                  }
                >
                  {empCap.current}/{empCap.max} {isNp ? 'कर्मचारी' : 'employees'}
                </span>
              )}
              {features.roster && features.fileDownload && features.downloadReports && <div className="relative">
                <button
                  onClick={() => setShowRosterMenu(!showRosterMenu)}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  {isNp ? 'रोस्टर' : 'Roster'}
                </button>
                {showRosterMenu && (
                  <div className="absolute right-0 top-full z-50 mt-1 w-60 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
                    <label className="mb-1.5 block text-xs font-medium text-slate-500">
                      {isNp ? 'अवधि' : 'Period'}
                    </label>
                    <div className="mb-3 flex gap-1.5">
                      {(
                        [
                          { value: 'weekly', en: 'Weekly', np: 'साप्ताहिक' },
                          { value: 'fortnightly', en: '2 Weeks', np: '२ हप्ता' },
                          { value: 'monthly', en: 'Monthly', np: 'मासिक' },
                        ] as const
                      ).map(({ value, en, np }) => (
                        <button
                          key={value}
                          onClick={() => setRosterPeriod(value)}
                          className={`flex-1 rounded-lg border py-1.5 text-xs font-medium transition-all ${
                            rosterPeriod === value
                              ? 'border-slate-800 bg-slate-800 text-white'
                              : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'
                          }`}
                        >
                          {isNp ? np : en}
                        </button>
                      ))}
                    </div>
                    <label className="mb-3 flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                      <input
                        type="checkbox"
                        checked={rosterIncludeTime}
                        onChange={(e) => setRosterIncludeTime(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      {isNp ? 'शिफ्ट समय देखाउनुहोस्' : 'Include shift times'}
                    </label>
                    <button
                      onClick={async () => {
                        setShowRosterMenu(false)
                        const url =
                          (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001') +
                          `/api/v1/reports/roster?period=${rosterPeriod}&includeTime=${rosterIncludeTime}`
                        try {
                          const res = await fetch(url, {
                            credentials: 'include',
                            headers: { 'X-Requested-With': 'XMLHttpRequest' },
                          })
                          if (!res.ok) throw new Error('Failed to generate roster')
                          const blob = await res.blob()
                          const blobUrl = URL.createObjectURL(blob)
                          window.open(blobUrl, '_blank')
                        } catch {
                          setError(isNp ? 'रोस्टर बनाउन सकिएन' : 'Could not generate roster')
                        }
                      }}
                      className="w-full rounded-lg ax-primary py-2 text-xs font-medium text-white transition-colors"
                    >
                      {isNp ? 'PDF डाउनलोड' : 'Download PDF'}
                    </button>
                  </div>
                )}
              </div>}
              <button
                onClick={openCreate}
                disabled={historicalReadOnly || (empCap !== null && empCap.max !== null && empCap.current >= empCap.max)}
                className="flex items-center gap-1.5 rounded-lg ax-primary px-4 py-2 text-xs font-medium text-white transition-colors disabled:cursor-not-allowed disabled:opacity-40"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {isNp ? 'नयाँ कर्मचारी' : 'New employee'}
              </button>
            </div>
          </div>
          <div className="mt-3 flex flex-col gap-2 md:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value)
                  setCurrentPage(1)
                }}
                placeholder={isNp ? 'नाम, इमेल, ID खोज्नुहोस्...' : 'Search name, email, ID...'}
                className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-4 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200"
              />
            </div>
            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value as any)
                setCurrentPage(1)
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
            >
              <option value="ALL">{isNp ? 'सबै भूमिका' : 'All roles'}</option>
              <option value="ORG_ADMIN">{isNp ? 'प्रशासक' : 'Admin'}</option>
              <option value="BRANCH_ADMIN">{isNp ? 'शाखा प्रशासक' : 'Branch admin'}</option>
              <option value="ORG_ACCOUNTANT">{isNp ? 'लेखापाल' : 'Accountant'}</option>
              <option value="EMPLOYEE">{isNp ? 'कर्मचारी' : 'Employee'}</option>
            </select>
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as any)
                setCurrentPage(1)
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
            >
              <option value="ALL">{isNp ? 'सबै स्थिति' : 'All status'}</option>
              <option value="ACTIVE">{isNp ? 'सक्रिय' : 'Active'}</option>
              <option value="INACTIVE">{isNp ? 'निष्क्रिय' : 'Inactive'}</option>
            </select>
          </div>
        </div>

        {/* Users Table */}
          {listError && <div role="alert" className="p-4 text-sm text-rose-700">Could not load employees. <button onClick={refreshDirectory} className="font-semibold underline">Retry</button></div>}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px]">
              <thead className="ax-table-heading">
                <tr className="border-b border-slate-100 bg-slate-50/50">
                  <th scope="col" aria-sort={sortDir==='asc'?'ascending':'descending'} className="px-4 py-2.5 text-left text-sm font-semibold text-slate-600">
                    <button type="button" className="inline-flex items-center gap-1 hover:text-teal-700" onClick={()=>{setSortDir(d=>d==='asc'?'desc':'asc');setCurrentPage(1)}}>{isNp?'कर्मचारी':'Employee'} <span aria-hidden="true">{sortDir==='asc'?'↑':'↓'}</span></button>
                  </th>
                  <th className="px-4 py-2.5 text-left text-sm font-semibold text-slate-600">
                    {isNp ? 'इमेल' : 'Email'}
                  </th>
                  <th className="px-4 py-2.5 text-left text-sm font-semibold text-slate-600">
                    {isNp ? 'भूमिका' : 'Role'}
                  </th>
                  <th className="px-4 py-2.5 text-left text-sm font-semibold text-slate-600">
                    {isNp ? 'स्थिति' : 'Status'}
                  </th>
                  {isMultiBranch && (
                    <th className="hidden px-4 py-2.5 text-left text-sm font-semibold text-slate-600 md:table-cell">
                      {isNp ? 'शाखा' : 'Branch'}
                    </th>
                  )}
                  <th className="hidden px-4 py-2.5 text-left text-sm font-semibold text-slate-600 lg:table-cell">
                    {isNp ? 'शिफ्ट' : 'Shift'}
                  </th>
                  <th className="px-4 py-2.5 text-right text-sm font-semibold text-slate-600">
                    {isNp ? 'कार्य' : 'Actions'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isActive = u.status === 'ACTIVE' || u.isActive
                  return (
                    <tr key={u.id} onClick={event=>{if(!(event.target as HTMLElement).closest('a,button,input,select,textarea,[role="button"]'))router.push(`/users/${u.id}`)}} className="group cursor-pointer transition-colors hover:bg-[#e3f2ee] focus-within:bg-[#e3f2ee]">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100">
                            <span className="text-xs font-medium text-slate-700">
                              {u.firstName[0]}
                              {u.lastName[0]}
                            </span>
                          </div>
                          <div>
                            <NextLink href={`/users/${u.id}`} className="text-base font-semibold text-slate-900 hover:text-teal-800 focus-visible:underline">{u.firstName} {u.lastName}</NextLink>
                            <div className="text-xs text-slate-500">{u.employeeId}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-sm text-slate-600">{u.email}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={
                            u.role === 'ORG_ADMIN'
                              ? 'inline-flex items-center rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-900'
                              : u.role === 'BRANCH_ADMIN'
                                ? 'inline-flex items-center rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-700'
                                : u.role === 'ORG_ACCOUNTANT'
                                  ? 'inline-flex items-center rounded-md bg-purple-50 px-2 py-1 text-xs font-medium text-purple-700'
                                  : 'inline-flex items-center rounded-md bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700'
                          }
                        >
                          {u.role === 'ORG_ADMIN'
                            ? isNp
                              ? 'प्रशासक'
                              : 'Admin'
                            : u.role === 'BRANCH_ADMIN'
                              ? isNp
                                ? 'शाखा प्रशासक'
                                : 'Branch Admin'
                              : u.role === 'ORG_ACCOUNTANT'
                                ? isNp
                                  ? 'लेखापाल'
                                  : 'Accountant'
                                : isNp
                                  ? 'कर्मचारी'
                                  : 'Employee'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <button
                          disabled={historicalReadOnly}
                          onClick={() => toggleStatus(u)}
                          className="flex items-center gap-1.5 rounded-md px-1 py-1 hover:bg-white/80"
                          aria-label={`${isActive?'Deactivate':'Activate'} ${u.firstName} ${u.lastName}`}
                        >
                          <span
                            className={`inline-block h-1.5 w-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-rose-500'}`}
                          />
                          <span
                            className={`text-xs font-medium ${isActive ? 'text-emerald-700' : 'text-rose-700'}`}
                          >
                            {isActive
                              ? isNp
                                ? 'सक्रिय'
                                : 'Active'
                              : isNp
                                ? 'निष्क्रिय'
                                : 'Inactive'}
                          </span>
                        </button>
                      </td>
                      {isMultiBranch && (
                        <td className="hidden px-4 py-2.5 md:table-cell">
                          {u.branchId && branchById[u.branchId] ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                              <Building2 className="h-3 w-3" />
                              {branchById[u.branchId].name}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-300">—</span>
                          )}
                        </td>
                      )}
                      <td className="hidden px-4 py-2.5 lg:table-cell">
                        {u.shiftStartTime && u.shiftEndTime ? (
                          <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-700">
                            {u.shiftStartTime} - {u.shiftEndTime}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">
                            {isNp ? 'पूर्वनिर्धारित' : 'Default'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            disabled={historicalReadOnly}
                            onClick={() => openEdit(u)}
                            className="rounded-md p-1.5 text-slate-600 transition-colors hover:bg-white hover:text-teal-800"
                            title={isNp ? 'सम्पादन' : 'Edit'} aria-label={`Edit ${u.firstName} ${u.lastName}`}
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </button>
                          <button
                            disabled={historicalReadOnly}
                            onClick={() => removeUser(u)}
                            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                            title={isNp ? 'संगठनबाट हटाउनुहोस्' : 'Remove'} aria-label={`Remove ${u.firstName} ${u.lastName}`}
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
                {users.length === 0 && !listError && (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">
                      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100">
                        <Users className="h-6 w-6 text-slate-400" />
                      </div>
                      <p className="mb-1 text-sm font-medium text-slate-900">
                        {loading?(isNp?'लोड हुँदैछ':'Loading employees…'):(isNp?'कुनै कर्मचारी भेटिएन':'No employees found')}
                      </p>
                      <p className="text-xs text-slate-500">
                        {isNp
                          ? 'नयाँ कर्मचारी थप्न माथिको बटन प्रयोग गर्नुहोस्'
                          : (searchTerm||roleFilter!=='ALL'||statusFilter!=='ALL'?'Try a different search or filter.':'Add a new employee to get started')}
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {total > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3">
                {/* Left: record range + page-size picker */}
                <div className="flex items-center gap-3">
                  <p className="text-xs text-slate-500">
                    {isNp
                      ? `जम्मा ${total} मध्ये ${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, total)} देखाइएको`
                      : `Showing ${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, total)} of ${total}`}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-slate-400">{isNp ? 'देखाउनुहोस्:' : 'Show:'}</span>
                    <select
                      value={pageSize}
                      onChange={(e) => setPageSize(Number(e.target.value))}
                      className="rounded-md border border-slate-200 py-1 pl-2 pr-6 text-xs text-slate-600 focus:outline-none focus:ring-2 focus:ring-slate-200"
                    >
                      {[10, 20, 50, 100].map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Right: page navigation */}
                {totalPages > 1 && (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => loadUsers(currentPage - 1)}
                      disabled={currentPage === 1}
                      className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      {isNp ? 'अघिल्लो' : 'Prev'}
                    </button>
                    {(() => {
                      const pages: (number | '...')[] = []
                      if (totalPages <= 7) {
                        for (let i = 1; i <= totalPages; i++) pages.push(i)
                      } else {
                        pages.push(1)
                        if (currentPage > 3) pages.push('...')
                        for (let p = Math.max(2, currentPage - 1); p <= Math.min(totalPages - 1, currentPage + 1); p++) pages.push(p)
                        if (currentPage < totalPages - 2) pages.push('...')
                        pages.push(totalPages)
                      }
                      return pages.map((p, i) =>
                        p === '...' ? (
                          <span key={`e${i}`} className="px-1 text-xs text-slate-400">…</span>
                        ) : (
                          <button
                            key={p}
                            onClick={() => loadUsers(p as number)}
                            className={`min-w-[28px] rounded-lg border px-2 py-1.5 text-xs transition-colors ${p === currentPage ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                          >{p}</button>
                        )
                      )
                    })()}
                    <button
                      onClick={() => loadUsers(currentPage + 1)}
                      disabled={currentPage >= totalPages}
                      className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40"
                    >
                      {isNp ? 'अर्को' : 'Next'}
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      <EmployeeDetailModal
        isOpen={!!docUserId}
        onClose={() => setDocUserId(null)}
        user={users.find((u) => u.id === docUserId) || null}
        language={language}
      />

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/20 p-4 pt-10">
          <div className="mb-10 w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-slate-100 p-1.5">
                  {editingUser ? (
                    <Edit className="h-4 w-4 text-slate-600" />
                  ) : (
                    <UserPlus className="h-4 w-4 text-slate-600" />
                  )}
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    {editingUser
                      ? isNp
                        ? 'कर्मचारी सम्पादन'
                        : 'Edit employee'
                      : isNp
                        ? 'कर्मचारी थप्नुहोस्'
                        : 'Add employee'}
                  </h2>
                  {!editingUser && (
                    <p className="mt-0.5 text-xs text-slate-400">
                      {isNp
                        ? 'नयाँ सिर्जना गर्नुहोस् वा प्लेटफर्म ID बाट थप्नुहोस्'
                        : 'Create new or add by Platform ID'}
                    </p>
                  )}
                </div>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!editingUser && (
              <div className="px-5 pt-4">
                <div className="flex rounded-lg bg-slate-100 p-1">
                  <button
                    onClick={() => {
                      setModalMode('create')
                      setError('')
                    }}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors ${modalMode === 'create' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {isNp ? 'नयाँ सिर्जना' : 'Create new'}
                  </button>
                  <button
                    onClick={() => {
                      setModalMode('existing')
                      setError('')
                    }}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors ${modalMode === 'existing' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                  >
                    <Link className="h-3.5 w-3.5" />
                    {isNp ? 'प्लेटफर्म ID बाट' : 'Add existing'}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-4 p-5">
              {error && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* CREATE / EDIT FORM */}
              {(modalMode === 'create' || editingUser) && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-500">
                        {isNp ? 'पहिलो नाम' : 'First name'} <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={formData.firstName}
                        onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-500">
                        {isNp ? 'थर' : 'Last name'} <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={formData.lastName}
                        onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                      />
                    </div>
                  </div>

                  {!editingUser && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-500">
                        {isNp ? 'इमेल' : 'Email'} <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="email"
                          value={formData.email}
                          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                        />
                      </div>
                    </div>
                  )}

                  {editingUser && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-500">
                        {isNp ? 'नयाँ पासवर्ड (ऐच्छिक)' : 'New password (optional)'}
                      </label>
                      <div className="relative">
                        <Key className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="password"
                          value={formData.password}
                          onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                          placeholder={isNp ? 'खाली छोड्नुहोस्' : 'Leave blank to keep'}
                          className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      {isNp ? 'PAN नम्बर' : 'PAN number'}
                      {!editingUser && <span className="text-rose-500">*</span>}
                    </label>
                    <input
                      type="text"
                      value={formData.panNumber}
                      onChange={(e) => setFormData({ ...formData, panNumber: e.target.value })}
                      placeholder={isNp ? 'PAN नम्बर...' : 'PAN number...'}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                    />
                  </div>

                  {/* DATE OF BIRTH */}
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      {isNp ? 'जन्म मिति (ऐच्छिक)' : 'Date of birth (optional)'}
                    </label>
                    <BSDatePicker
                      value={formData.dateOfBirth}
                      onChange={(val) => setFormData({ ...formData, dateOfBirth: val })}
                      max={new Date().toISOString().split('T')[0]}
                      placeholder={isNp ? 'मिति छान्नुहोस्' : 'Select date'}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      {isNp ? 'भूमिका' : 'Role'}
                    </label>
                    <select
                      value={formData.role}
                      onChange={(e) => setFormData({ ...formData, role: e.target.value as any })}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                    >
                      <option value="EMPLOYEE">{isNp ? 'कर्मचारी' : 'Employee'}</option>
                      <option value="ORG_ACCOUNTANT">{isNp ? 'लेखापाल' : 'Accountant'}</option>
                      {!isBranchAdmin &&
                        (isMultiBranch || editingUser?.role === 'BRANCH_ADMIN') && (
                          <option value="BRANCH_ADMIN">
                            {isNp ? 'शाखा प्रशासक' : 'Branch Admin'}
                          </option>
                        )}
                      {!isBranchAdmin && (
                        <option value="ORG_ADMIN">{isNp ? 'प्रशासक' : 'Admin'}</option>
                      )}
                    </select>
                  </div>

                  {isMultiBranch && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-500">
                        {isNp ? 'शाखा' : 'Branch'}
                      </label>
                      <select
                        value={formData.branchId}
                        onChange={(e) => setFormData({ ...formData, branchId: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                      >
                        {branches.length === 0 && (
                          <option value="">
                            {isNp ? 'मुख्य शाखा (पूर्वनिर्धारित)' : 'Main Branch (default)'}
                          </option>
                        )}
                        {branches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                            {b.isMain ? (isNp ? ' (मुख्य)' : ' (Main)') : ''}
                          </option>
                        ))}
                      </select>
                      {editingUser &&
                        formData.branchId !== (editingUser.branchId ?? mainBranchId) && (
                          <p className="mt-1 text-xs text-amber-600">
                            {isNp
                              ? 'यो कर्मचारीलाई नयाँ शाखामा सार्न लागिएको छ'
                              : 'This employee will be reassigned to a new branch'}
                          </p>
                        )}
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      {isNp ? 'कार्य समय (ऐच्छिक)' : 'Work shift (optional)'}
                    </label>
                    <p className="mb-2 text-xs text-slate-400">
                      {isNp
                        ? 'खाली छोड्नुभयो भने संगठनको पूर्वनिर्धारित समय लागू हुन्छ'
                        : 'Leave empty to use organization default schedule'}
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs text-slate-400">
                          {isNp ? 'सुरु' : 'Start'}
                        </label>
                        <input
                          type="time"
                          value={formData.shiftStartTime}
                          onChange={(e) =>
                            setFormData({ ...formData, shiftStartTime: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-slate-400">
                          {isNp ? 'अन्त्य' : 'End'}
                        </label>
                        <input
                          type="time"
                          value={formData.shiftEndTime}
                          onChange={(e) =>
                            setFormData({ ...formData, shiftEndTime: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Per-Employee Working Days */}
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-slate-500">
                      {isNp ? 'कार्य दिनहरू (कर्मचारी)' : 'Working Days (Employee)'}
                    </label>
                    <p className="mb-2 text-xs text-slate-400">
                      {isNp
                        ? 'खाली छोड्नुभयो भने संगठनको पूर्वनिर्धारित दिन लागू हुन्छ'
                        : 'Leave empty to use organization default'}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { day: 0, en: 'Sun', np: 'आइत' },
                        { day: 1, en: 'Mon', np: 'सोम' },
                        { day: 2, en: 'Tue', np: 'मंगल' },
                        { day: 3, en: 'Wed', np: 'बुध' },
                        { day: 4, en: 'Thu', np: 'बिहि' },
                        { day: 5, en: 'Fri', np: 'शुक्र' },
                        { day: 6, en: 'Sat', np: 'शनि' },
                      ].map(({ day, en, np }) => {
                        const activeDays = formData.workingDays
                          ? formData.workingDays.split(',').map(Number)
                          : []
                        const isActive = activeDays.includes(day)
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() => {
                              const current = formData.workingDays
                                ? formData.workingDays.split(',').map(Number)
                                : []
                              const updated = isActive
                                ? current.filter((d) => d !== day)
                                : [...current, day].sort()
                              setFormData({
                                ...formData,
                                workingDays: updated.length > 0 ? updated.join(',') : '',
                              })
                            }}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${
                              isActive
                                ? 'border-slate-800 bg-slate-800 text-white'
                                : 'border-slate-200 bg-white text-slate-400 hover:border-slate-300'
                            }`}
                          >
                            {isNp ? np : en}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {!editingUser && (
                    <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-400">
                      {isNp
                        ? 'हाजिरी PIN स्वचालित रूपमा उत्पन्न हुनेछ'
                        : 'Attendance PIN will be auto-generated'}
                    </p>
                  )}

                  <div className="flex gap-3 pt-2">
                    <button
                      onClick={() => setShowModal(false)}
                      className="flex-1 rounded-lg border border-slate-200 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
                    >
                      {isNp ? 'रद्द' : 'Cancel'}
                    </button>
                    <button
                      onClick={handleSubmit}
                      disabled={saving}
                      className="flex flex-1 items-center justify-center gap-2 rounded-lg ax-primary py-2 text-xs font-medium text-white transition-colors disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {saving
                        ? isNp
                          ? 'सुरक्षित गर्दै...'
                          : 'Saving...'
                        : editingUser
                          ? isNp
                            ? 'अपडेट'
                            : 'Update'
                          : isNp
                            ? 'सिर्जना'
                            : 'Create'}
                    </button>
                  </div>
                </>
              )}

              {/* ADD EXISTING FORM */}
              {modalMode === 'existing' && !editingUser && (
                <>
                  <div className="rounded-lg border border-blue-200 bg-blue-50 p-3">
                    <p className="text-xs leading-relaxed text-blue-700">
                      {isNp
                        ? 'कर्मचारीको ८ अंकको प्लेटफर्म ID प्रविष्ट गर्नुहोस्। उनीहरूको अवस्थित खाता तपाईंको संगठनमा लिंक हुनेछ।'
                        : "Enter the employee's 8-digit Platform ID. Their existing account will be linked to your organization."}
                    </p>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      {isNp ? 'प्लेटफर्म ID' : 'Platform ID'}{' '}
                      <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Link className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={existingFormData.platformId}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '').slice(0, 8)
                          setExistingFormData({ ...existingFormData, platformId: val })
                        }}
                        placeholder="12345678"
                        maxLength={8}
                        className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-4 font-mono text-sm tracking-wider focus:outline-none focus:ring-2 focus:ring-slate-200"
                      />
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {isNp
                        ? 'कर्मचारीले आफ्नो प्रोफाइलमा प्लेटफर्म ID पाउन सक्छन्'
                        : 'Employee can find their Platform ID in their profile'}
                    </p>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      {isNp ? 'भूमिका' : 'Role'}
                    </label>
                    <select
                      value={existingFormData.role}
                      onChange={(e) =>
                        setExistingFormData({ ...existingFormData, role: e.target.value as any })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                    >
                      <option value="EMPLOYEE">{isNp ? 'कर्मचारी' : 'Employee'}</option>
                      <option value="ORG_ACCOUNTANT">{isNp ? 'लेखापाल' : 'Accountant'}</option>
                      {!isBranchAdmin && isMultiBranch && (
                        <option value="BRANCH_ADMIN">
                          {isNp ? 'शाखा प्रशासक' : 'Branch Admin'}
                        </option>
                      )}
                      {!isBranchAdmin && (
                        <option value="ORG_ADMIN">{isNp ? 'प्रशासक' : 'Admin'}</option>
                      )}
                    </select>
                  </div>
                  {isMultiBranch && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-500">
                        {isNp ? 'शाखा' : 'Branch'}
                      </label>
                      <select
                        value={existingFormData.branchId}
                        onChange={(e) =>
                          setExistingFormData({ ...existingFormData, branchId: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                      >
                        {branches.length === 0 && (
                          <option value="">
                            {isNp ? 'मुख्य शाखा (पूर्वनिर्धारित)' : 'Main Branch (default)'}
                          </option>
                        )}
                        {branches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                            {b.isMain ? (isNp ? ' (मुख्य)' : ' (Main)') : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      {isNp ? 'PAN नम्बर' : 'PAN number'}
                      <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={existingFormData.panNumber}
                      onChange={(e) =>
                        setExistingFormData({ ...existingFormData, panNumber: e.target.value })
                      }
                      placeholder={isNp ? 'PAN नम्बर...' : 'PAN number...'}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      {isNp ? 'कार्य समय (ऐच्छिक)' : 'Work shift (optional)'}
                    </label>
                    <p className="mb-2 text-xs text-slate-400">
                      {isNp
                        ? 'खाली छोड्नुभयो भने संगठनको पूर्वनिर्धारित समय लागू हुन्छ'
                        : 'Leave empty to use organization default schedule'}
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs text-slate-400">
                          {isNp ? 'सुरु' : 'Start'}
                        </label>
                        <input
                          type="time"
                          value={existingFormData.shiftStartTime}
                          onChange={(e) =>
                            setExistingFormData({
                              ...existingFormData,
                              shiftStartTime: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-slate-400">
                          {isNp ? 'अन्त्य' : 'End'}
                        </label>
                        <input
                          type="time"
                          value={existingFormData.shiftEndTime}
                          onChange={(e) =>
                            setExistingFormData({
                              ...existingFormData,
                              shiftEndTime: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Per-Employee Working Days */}
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-slate-500">
                      {isNp ? 'कार्य दिनहरू (कर्मचारी)' : 'Working Days (Employee)'}
                    </label>
                    <p className="mb-2 text-xs text-slate-400">
                      {isNp
                        ? 'खाली छोड्नुभयो भने संगठनको पूर्वनिर्धारित दिन लागू हुन्छ'
                        : 'Leave empty to use organization default'}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { day: 0, en: 'Sun', np: 'आइत' },
                        { day: 1, en: 'Mon', np: 'सोम' },
                        { day: 2, en: 'Tue', np: 'मंगल' },
                        { day: 3, en: 'Wed', np: 'बुध' },
                        { day: 4, en: 'Thu', np: 'बिहि' },
                        { day: 5, en: 'Fri', np: 'शुक्र' },
                        { day: 6, en: 'Sat', np: 'शनि' },
                      ].map(({ day, en, np }) => {
                        const activeDays = existingFormData.workingDays
                          ? existingFormData.workingDays.split(',').map(Number)
                          : []
                        const isActive = activeDays.includes(day)
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() => {
                              const current = existingFormData.workingDays
                                ? existingFormData.workingDays.split(',').map(Number)
                                : []
                              const updated = isActive
                                ? current.filter((d) => d !== day)
                                : [...current, day].sort()
                              setExistingFormData({
                                ...existingFormData,
                                workingDays: updated.length > 0 ? updated.join(',') : '',
                              })
                            }}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${
                              isActive
                                ? 'border-slate-800 bg-slate-800 text-white'
                                : 'border-slate-200 bg-white text-slate-400 hover:border-slate-300'
                            }`}
                          >
                            {isNp ? np : en}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button
                      onClick={() => setShowModal(false)}
                      className="flex-1 rounded-lg border border-slate-200 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
                    >
                      {isNp ? 'रद्द' : 'Cancel'}
                    </button>
                    <button
                      onClick={handleAddExisting}
                      disabled={saving || existingFormData.platformId.length !== 8}
                      className="flex flex-1 items-center justify-center gap-2 rounded-lg ax-primary py-2 text-xs font-medium text-white transition-colors disabled:opacity-50"
                    >
                      <Link className="h-3.5 w-3.5" />
                      {saving
                        ? isNp
                          ? 'थप्दै...'
                          : 'Adding...'
                        : isNp
                          ? 'संगठनमा थप्नुहोस्'
                          : 'Add to organization'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  )
}
