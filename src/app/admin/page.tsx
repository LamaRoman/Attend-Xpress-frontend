'use client'

import { useState, useEffect, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/auth-context'
import { api } from '@/lib/api'
import AdminLayout from '@/components/AdminLayout'
import MiniCalendar from '@/components/MiniCalendar'
import DateConverter from '@/components/DateConverter'
import { adToBS, BS_MONTHS_EN } from '@/components/BSDatePicker'
import {
  ArrowRight,
  Users,
  UserCheck,
  Clock3,
  QrCode,
  FileText,
  RefreshCw,
  CircleAlert,
  X,
  Search,
  XCircle,
  Cake,
  CalendarDays,
  ArrowLeftRight,
  ChevronDown,
  CreditCard,
  Table2,
  Building2,
  Navigation,
  type LucideIcon,
} from 'lucide-react'

/**
 * A slim, clickable header bar that reveals its children when expanded.
 * Collapsed by default — used to tuck the calendar / date converter away so
 * the dashboard stays compact. Defined at module scope to avoid re-creation.
 */
function CollapsibleSection({
  title,
  subtitle,
  icon: Icon,
  children,
  defaultOpen = false,
}: {
  title: string
  subtitle?: string
  icon: LucideIcon
  children: ReactNode
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left transition-colors hover:border-teal-300 hover:bg-teal-50"
      >
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50">
          <Icon className="h-4 w-4 text-teal-700" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && <div className="mt-3">{children}</div>}
    </div>
  )
}

/** Decorative preview of the employees already returned by the scoped daily report. */
function EmployeeAvatarStack({ employees, total, isNp, onDark = false }: {
  employees: { id: string; firstName: string; lastName: string }[]
  total: number
  isNp: boolean
  onDark?: boolean
}) {
  const shown = employees.slice(0, Math.min(total, 5))
  const remaining = Math.max(0, total - shown.length)
  const tones = ['bg-indigo-700', 'bg-teal-700', 'bg-amber-700', 'bg-pink-700', 'bg-blue-700']
  if (!shown.length) return null
  return <span aria-hidden="true" className="mt-0.5 flex min-w-0 items-center gap-1.5">
    <span className="flex shrink-0 -space-x-1.5">
      {shown.map((employee,index)=><span key={employee.id} title={`${employee.firstName} ${employee.lastName}`} className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 text-[8.5px] font-semibold leading-none text-white sm:h-6 sm:w-6 ${onDark?'border-[#115e59]':'border-white'} ${tones[index]}`}>{[employee.firstName, employee.lastName].map(name=>Array.from(name.trim())[0]??'').join('').toUpperCase()}</span>)}
    </span>
    {remaining>0 && <span className={`shrink-0 text-xs font-semibold leading-none ${onDark?'text-teal-100':'text-slate-600'}`} title={isNp?`${remaining} थप कर्मचारी`:`${remaining} more employees`}>+{remaining}</span>}
  </span>
}

interface PresentRecord {
  employee: { id: string; firstName: string; lastName: string; employeeId: string }
  checkInTime: string
  checkOutTime: string | null
  status: string
}

interface AbsentEmployee {
  id: string
  firstName: string
  lastName: string
  employeeId: string
  email: string
  membershipId: string
}

interface DailyReport {
  summary: {
    totalEmployees: number
    totalPresent: number
    totalAbsent: number
    attendanceRate: number
    totalHoursWorked: number
    lateArrivals?: number
  }
  present: PresentRecord[]
  absent: AbsentEmployee[]
}

interface ApprovedLeavePage {
  leaves: Array<{ membershipId: string; status: string; deletedAt?: string | null }>
  pagination: { total: number; limit: number; offset: number; hasMore: boolean }
}

async function loadApprovedLeaveMemberships(today: string): Promise<Set<string>> {
  const memberships = new Set<string>()
  let offset = 0
  for (;;) {
    const params = new URLSearchParams({status:'APPROVED',fromDate:today,toDate:today,limit:'100',offset:String(offset)})
    const response = await api.get('/api/v1/leaves?' + params)
    if (response.error || !response.data) throw new Error('Unable to load approved leave')
    const data = response.data as ApprovedLeavePage
    if (!Array.isArray(data.leaves) || !data.pagination) throw new Error('Invalid leave response')
    for (const row of data.leaves) if (row.status==='APPROVED' && !row.deletedAt && row.membershipId) memberships.add(row.membershipId)
    if (!data.pagination.hasMore) return memberships
    if (!data.leaves.length || offset + data.leaves.length >= data.pagination.total) throw new Error('Incomplete leave response')
    offset += data.leaves.length
  }
}

interface BirthdayEmployee {
  id: string
  firstName: string
  lastName: string
  employeeId: string | null
  dateOfBirth: string
  daysUntil: number
  isToday: boolean
}

export default function AdminDashboard() {
  const { user, isLoading, language, calendarMode, features } = useAuth()
  const router = useRouter()
  const isNp = language === 'NEPALI'
  const isBs = calendarMode === 'NEPALI'

  const [stats, setStats] = useState({
    totalEmployees: 0,
    todayPresent: 0,
    todayAbsent: 0,
    avgAttendance: 0,
    lateArrivals: 0,
  })
  const [reportLoading, setReportLoading] = useState(true)
  const [reportError, setReportError] = useState(false)
  const [presentList, setPresentList] = useState<PresentRecord[]>([])
  const [absentList, setAbsentList] = useState<AbsentEmployee[]>([])
  const [onLeaveList, setOnLeaveList] = useState<AbsentEmployee[]>([])
  const [leaveUnavailable, setLeaveUnavailable] = useState(false)
  const [slideOver, setSlideOver] = useState<'present' | 'absent' | 'leave' | null>(null)
  const [search, setSearch] = useState('')
  const [birthdays, setBirthdays] = useState<BirthdayEmployee[]>([])
  const [showBirthdayToast, setShowBirthdayToast] = useState(true)
  useEffect(() => {
    if (user) {
      loadStats()
      loadBirthdays()
    }
  }, [user, features.leave])

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSlideOver(null)
    }
    if (slideOver) document.addEventListener('keydown', handleEsc)
    return () => document.removeEventListener('keydown', handleEsc)
  }, [slideOver])

  const loadStats = async () => {
    const now = new Date()
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    setReportLoading(true)
    setReportError(false)
    setLeaveUnavailable(false)
    setOnLeaveList([])
    const reportPromise = api.get('/api/v1/reports/daily?date=' + today)
    const leavePromise = features.leave
      ? loadApprovedLeaveMemberships(today).then(ids=>({ids,failed:false})).catch(()=>({ids:new Set<string>(),failed:true}))
      : Promise.resolve({ids:new Set<string>(),failed:false})
    const [res,leave] = await Promise.all([reportPromise,leavePromise])
    if (res.data) {
      const data = res.data as DailyReport
      // A checked-in employee remains Present even with an overlapping leave record;
      // approved leave otherwise occupies a distinct category, never both.
      const absent = data.absent || []
      const approvedLeave = absent.filter(emp=>leave.ids.has(emp.membershipId))
      const unchecked = absent.filter(emp=>!leave.ids.has(emp.membershipId))
      setStats({
        totalEmployees: data.summary.totalEmployees,
        todayPresent: data.summary.totalPresent,
        todayAbsent: unchecked.length,
        avgAttendance: data.summary.attendanceRate,
        lateArrivals: data.summary.lateArrivals ?? 0,
      })
      setPresentList(data.present || [])
      setAbsentList(leave.failed?[]:unchecked)
      setOnLeaveList(leave.failed?[]:approvedLeave)
      setLeaveUnavailable(leave.failed)
    } else {
      setReportError(true)
    }
    setReportLoading(false)
  }

  const loadBirthdays = async () => {
    const res = await api.get('/api/v1/users/upcoming-birthdays?days=30')
    if (res.data && Array.isArray(res.data)) setBirthdays(res.data as BirthdayEmployee[])
  }

  const openSlideOver = (type: 'present' | 'absent' | 'leave') => {
    setSearch('')
    setSlideOver(type)
  }

  const formatTime = (d: string) =>
    new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })

  const formatBirthday = (dob: string) => {
    const d = new Date(dob)
    return d.toLocaleDateString(isNp ? 'ne-NP' : 'en-US', { month: 'long', day: 'numeric' })
  }

  const latestPresent = Array.from(new Map([...presentList].sort((a,b) => new Date(a.checkInTime).getTime() - new Date(b.checkInTime).getTime()).map(r => [r.employee.id,r])).values()).sort((a,b) => new Date(b.checkInTime).getTime() - new Date(a.checkInTime).getTime())
  const presentEmployeePreview = latestPresent.map(r=>r.employee).filter(e=> e.firstName?.trim() || e.lastName?.trim()).sort((a,b)=>a.firstName.localeCompare(b.firstName)||a.lastName.localeCompare(b.lastName)||a.id.localeCompare(b.id))
  const filteredPresent = latestPresent.filter((r) =>
    `${r.employee.firstName} ${r.employee.lastName}`.toLowerCase().includes(search.toLowerCase()),
  )
  const filteredAbsent = (slideOver==='leave'?onLeaveList:absentList).filter((emp) =>
    `${emp.firstName} ${emp.lastName}`.toLowerCase().includes(search.toLowerCase()),
  )

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <div className="h-12 w-12 animate-spin rounded-full border-2 border-slate-100 border-t-slate-800" />
      </div>
    )
  }

  if (!user) return null

  const presentPct =
    stats.totalEmployees > 0
      ? Math.min(100, Math.round((stats.todayPresent / stats.totalEmployees) * 100))
      : 0

  const dateText = isBs ? (() => { const bs = adToBS(new Date()); return `${BS_MONTHS_EN[bs.month - 1]} ${bs.day}, ${bs.year} B.S.` })() : new Date().toLocaleDateString(isNp ? 'ne-NP' : 'en-GB', { weekday:'long', day:'numeric',month:'long',year:'numeric' })
  const cards = [
    { title: isNp ? 'उपस्थित नभएका' : 'Not clocked in', value: features.leave&&leaveUnavailable?'—':stats.todayAbsent, disabled:features.leave&&leaveUnavailable, icon: XCircle, tone: 'bg-rose-50 text-rose-700', action: () => openSlideOver('absent'), hint: isNp ? 'कर्मचारी हेर्नुहोस्' : 'View employees' },
    { title: isNp ? 'ढिलो आगमन' : 'Late arrivals', value: stats.lateArrivals, disabled:false, icon: Clock3, tone: 'bg-amber-50 text-amber-800', action: () => router.push('/admin/attendance/late-arrivals'), hint: isNp ? 'रेकर्ड हेर्नुहोस्' : 'Review arrivals' }
  ]
  if(features.leave) cards.splice(1,0,{title:isNp?'आज बिदामा':'On leave today',value:leaveUnavailable?'—':onLeaveList.length,disabled:leaveUnavailable,icon:CalendarDays,tone:'bg-teal-50 text-teal-700',action:()=>openSlideOver('leave'),hint:isNp?'स्वीकृत बिदा':'View approved leave'})

  return (
    <AdminLayout>
      <div className="space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">{user.organization?.name || 'Attend Xpress'}</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{isNp ? 'नमस्ते,' : 'Hello,'} {user.firstName}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700"><CalendarDays className="h-4 w-4 text-slate-500" />{dateText}</span>
            <button onClick={loadStats} disabled={reportLoading} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50" aria-label="Refresh attendance"><RefreshCw className={`h-4 w-4 ${reportLoading ? 'animate-spin' : ''}`} />{isNp ? 'रिफ्रेस' : 'Refresh'}</button>
          </div>
        </header>
        {reportError && <div role="alert" className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><CircleAlert className="h-5 w-5 shrink-0" />{isNp ? 'उपस्थिति लोड गर्न सकिएन।' : 'Attendance could not be loaded. Refresh to try again.'}</div>}
        <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-label="Attendance metrics" className="min-w-0 rounded-xl border border-teal-800 bg-[#115e59] p-3 text-white shadow-sm xl:col-span-2">
          <button onClick={()=>openSlideOver('present')} className="group flex w-full min-w-0 items-center gap-3 rounded-lg px-2 py-2.5 text-left text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/15"><UserCheck className="h-5 w-5"/></span>
            <div className="min-w-0 flex-1"><p className="text-sm font-semibold leading-5 text-teal-50">{isNp?'आज उपस्थित':'Present today'}</p><p className="mt-0.5 text-3xl font-bold leading-10 tabular-nums">{reportLoading||reportError?'—':stats.todayPresent}</p>{!reportLoading&&!reportError&&presentEmployeePreview.length>0?<><span className="sr-only">{isNp?'उपस्थिति हेर्नुहोस्':'View present'}</span><EmployeeAvatarStack employees={presentEmployeePreview} total={stats.todayPresent} isNp={isNp} onDark/></>:<p className="text-xs leading-5 text-teal-100">{isNp?'उपस्थिति हेर्नुहोस्':'View present'}</p>}</div>
            <div className="min-w-0 w-[36%] max-w-[300px] shrink-0 border-l border-teal-300/40 pl-3 sm:pl-4"><p className="text-xs leading-5 text-teal-100">{isNp?'उपस्थिति दर':'Attendance rate'}</p><p className="text-3xl font-bold leading-10 tabular-nums">{reportLoading||reportError?'—':`${presentPct}%`}</p><div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-teal-100" style={{width:`${reportLoading||reportError?0:presentPct}%`}}/></div></div>
            <ArrowRight className="hidden h-4 w-4 shrink-0 text-teal-100 sm:block"/>
          </button>
          <div className={`mt-1.5 grid ${features.leave?'grid-cols-3':'grid-cols-2'} divide-x divide-teal-300/30 border-t border-teal-300/30 pt-1.5`}>
            {cards.map(({title,value,icon:Icon,action,hint,disabled})=><button key={title} onClick={action} disabled={!!disabled||reportLoading||reportError} className="group flex min-w-0 items-start gap-1.5 rounded-sm px-2 py-1.5 text-left text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white sm:px-3 disabled:opacity-60">
              <Icon className="mt-0.5 hidden h-4 w-4 shrink-0 text-teal-100 sm:block"/>
              <div className="min-w-0 flex-1"><p className="text-sm font-medium leading-5 text-teal-100">{title}</p><p className="mt-0.5 text-2xl font-semibold leading-8 tabular-nums text-white">{reportLoading||reportError?'—':value}</p><span className="sr-only">{hint}</span></div>
              <ArrowRight className="hidden h-4 w-4 shrink-0 text-teal-100 group-hover:text-white sm:block"/>
            </button>)}
          </div>
          {features.leave&&leaveUnavailable&&!reportLoading&&!reportError&&<p className="mt-2 px-2 text-xs text-teal-100">{isNp?'बिदा लोड गर्न सकिएन। रिफ्रेस गर्नुहोस्।':'Approved leave unavailable. Refresh to see the breakdown.'}</p>}
        </section>
          <section aria-label={isNp?'छिटो पहुँच':'Quick actions'} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm xl:col-start-2 xl:row-start-2">
          <h2 className="mb-2.5 text-sm font-semibold text-slate-900">{isNp ? 'छिटो पहुँच' : 'Quick actions'}</h2>
          <div className="grid min-w-0 grid-cols-2 gap-2">
            {[
              {label:isNp?'कर्मचारी':'View employees',path:'/users',icon:Users,enabled:true},
              {label:isNp?'QR कोड':'View QR code',path:'/admin/qr',icon:QrCode,enabled:features.staticQR||features.rotatingQR},
              {label:isNp?'उपस्थिति':'Manage attendance',path:'/admin/attendance',icon:Clock3,enabled:true},
              {label:isNp?'प्रतिवेदन':'Attendance reports',path:'/admin/reports',icon:FileText,enabled:features.reports},
              {label:isNp?'बिदाहरू':'Manage holidays',path:'/holidays',icon:CalendarDays,enabled:features.holidays&&user.role==='ORG_ADMIN'},
              {label:isNp?'ढिलो आगमन':'Late arrivals',path:'/admin/attendance/late-arrivals',icon:CircleAlert,enabled:true},
              {label:isNp?'बिदा अनुरोध':'Leave requests',path:'/leaves',icon:CalendarDays,enabled:features.leave},
              {label:isNp?'तलब':'Payroll',path:'/payroll',icon:CreditCard,enabled:features.payroll},
              {label:isNp?'रोस्टर':'Shift roster',path:'/admin/roster',icon:Table2,enabled:features.roster&&user.role==='ORG_ADMIN'},
              {label:isNp?'शाखाहरू':'Branches',path:'/admin/branches',icon:Building2,enabled:features.multiBranch&&user.role==='ORG_ADMIN'},
              {label:isNp?'मेरो शाखा':'My branch',path:'/admin/my-branch',icon:Building2,enabled:user.role==='BRANCH_ADMIN'},
              {label:isNp?'फिल्ड ट्र्याकिङ':'Field tracking',path:'/admin/field-tracking',icon:Navigation,enabled:features.fieldTracking&&user.role==='ORG_ADMIN'},
            ].filter(item=>item.enabled).map(({label,path,icon:Icon})=><button key={path} onClick={()=>router.push(path)} className="ax-row group flex min-h-[68px] min-w-0 flex-col items-center justify-center gap-1 rounded-lg border border-slate-200 px-2 py-2 text-center text-sm font-medium leading-5 text-slate-700 hover:border-teal-300"><span className="grid h-7 w-7 place-items-center rounded-lg bg-teal-50 text-teal-700 group-hover:bg-white"><Icon className="h-4 w-4"/></span><span className="min-w-0">{label}</span></button>)}
          </div>
          </section>
          <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm xl:col-start-1 xl:row-start-2">
            <div className="flex items-center justify-between gap-2"><div><h2 className="text-lg font-semibold text-slate-900">{isNp ? 'आजको गतिविधि' : 'Today’s attendance activity'}</h2><p className="mt-1 text-xs text-slate-500">{isNp ? 'प्रत्येक कर्मचारीको पछिल्लो रेकर्ड' : 'Latest clock-in per employee'}</p></div><button onClick={()=>openSlideOver('present')} className="shrink-0 text-sm font-semibold text-teal-700 hover:underline">{isNp ? 'सबै हेर्नुहोस्' : 'View all'}</button></div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead className="ax-table-heading border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600"><tr><th className="rounded-l-md px-3 py-3">{isNp ? 'कर्मचारी' : 'Employee'}</th><th className="px-3 py-3">{isNp ? 'चेक इन' : 'Clock in'}</th><th className="rounded-r-md px-3 py-3">{isNp ? 'स्थिति' : 'Status'}</th></tr></thead>
                <tbody className="divide-y divide-slate-100">{!reportLoading && !reportError && latestPresent.slice(0,6).map(r=><tr key={r.employee.id}><td className="px-3 py-3"><div className="flex items-center gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-semibold text-teal-800">{r.employee.firstName[0]}{r.employee.lastName[0]}</span><div><div className="font-medium text-slate-900">{r.employee.firstName} {r.employee.lastName}</div><div className="text-xs text-slate-500">{r.employee.employeeId}</div></div></div></td><td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-700">{formatTime(r.checkInTime)}</td><td className="px-3 py-3"><span className={`inline-flex whitespace-nowrap items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold ${r.status==='CHECKED_IN' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-700'}`}><span className="h-1.5 w-1.5 rounded-full bg-current"/>{r.status==='CHECKED_IN' ? (isNp ? 'सक्रिय' : 'Clocked in') : r.status==='AUTO_CLOSED' ? (isNp ? 'स्वतः बन्द' : 'Auto-closed') : (isNp ? 'चेक आउट' : 'Clocked out')}</span></td></tr>)}</tbody>
              </table>
              {(reportLoading || reportError || latestPresent.length===0) && <div className="p-5 text-center text-sm text-slate-500">{reportLoading ? (isNp ? 'लोड हुँदैछ' : 'Loading attendance…') : reportError ? (isNp ? 'लोड गर्न सकिएन' : 'Attendance unavailable') : (isNp ? 'आज कुनै चेक इन छैन' : 'No attendance recorded today.')}</div>}
            </div>
          </section>
        </div>

        {/* Birthday Toast — today's birthdays only */}
        {showBirthdayToast && birthdays.filter((b) => b.isToday).length > 0 && (
          <div className="flex items-center gap-3 rounded-xl border border-purple-200 bg-purple-50 px-5 py-4">
            <span className="text-2xl">🎂</span>
            <div className="flex-1">
              <p className="text-sm font-semibold text-purple-900">
                {isNp ? 'आज जन्मदिन!' : 'Birthday today!'}
              </p>
              <p className="mt-0.5 text-xs text-purple-700">
                {birthdays
                  .filter((b) => b.isToday)
                  .map((b) => `${b.firstName} ${b.lastName}`)
                  .join(', ')}
              </p>
            </div>
            <button
              onClick={() => setShowBirthdayToast(false)}
              className="rounded-lg p-1.5 transition-colors hover:bg-purple-100"
            >
              <X className="h-4 w-4 text-purple-500" />
            </button>
          </div>
        )}

        {/* Date tools — collapsible, tucked away by default to keep things compact */}
        <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-5">
          <div className="min-w-0 xl:col-span-3">
            <CollapsibleSection
              title={isNp ? 'पात्रो' : 'Calendar'}
              subtitle={isBs ? (isNp ? 'नेपाली पात्रो' : 'Nepali (BS) calendar') : 'Gregorian (AD) calendar'}
              icon={CalendarDays}
            >
              <MiniCalendar isBs={isBs} isNp={isNp} expanded compactDashboard showHolidayList noLeaves={!features.leave} />
            </CollapsibleSection>
          </div>
          <div className="min-w-0 xl:col-span-2">
            <CollapsibleSection
              title={isNp ? 'मिति रूपान्तरण' : 'Date converter'}
              subtitle="BS ↔ AD"
              icon={ArrowLeftRight}
            >
              <DateConverter isNp={isNp} embedded />
            </CollapsibleSection>
          </div>
        </div>

        {/* Upcoming Birthdays — only shown when there are birthdays in the next 30 days */}
        {birthdays.length > 0 && (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-4">
                  <div className="rounded-lg p-2" style={{ background: '#fdf4ff' }}>
                    <Cake className="h-4 w-4" style={{ color: '#a855f7' }} />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      {isNp ? 'आगामी जन्मदिनहरू' : 'Upcoming birthdays'}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {isNp ? 'अर्को ३० दिनमा' : 'Next 30 days'} · {birthdays.length}{' '}
                      {isNp ? 'कर्मचारी' : birthdays.length === 1 ? 'employee' : 'employees'}
                    </p>
                  </div>
                </div>
                <div className="divide-y divide-slate-100">
                  {birthdays.map((emp) => (
                    <div
                      key={emp.id}
                      className={`flex items-center gap-3 px-5 py-3 transition-colors ${
                        emp.isToday ? 'bg-purple-50/40' : 'hover:bg-slate-50/50'
                      }`}
                    >
                      <div
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-xs font-medium"
                        style={
                          emp.isToday
                            ? { background: '#f3e8ff', color: '#9333ea' }
                            : { background: '#f1f5f9', color: '#475569' }
                        }
                      >
                        {emp.firstName[0]}
                        {emp.lastName[0]}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-slate-900">
                            {emp.firstName} {emp.lastName}
                          </span>
                          {emp.isToday && (
                            <span
                              className="rounded-full px-2 py-0.5 text-xs font-medium"
                              style={{ background: '#f3e8ff', color: '#9333ea' }}
                            >
                              {isNp ? 'आज! 🎂' : 'Today! 🎂'}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-400">
                          {formatBirthday(emp.dateOfBirth)}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        {emp.isToday ? (
                          <span className="text-base">🎉</span>
                        ) : (
                          <span className="text-xs font-medium text-slate-400">
                            {isNp
                              ? `${emp.daysUntil} दिनमा`
                              : `in ${emp.daysUntil} day${emp.daysUntil === 1 ? '' : 's'}`}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

      </div>

      {/* Slide-over */}
      {slideOver && (
        <>
          <div className="fixed inset-0 z-40 bg-black/20" onClick={() => setSlideOver(null)} />
          <div className="fixed inset-y-0 right-0 z-50 flex w-full flex-col bg-white shadow-xl sm:w-96">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {slideOver === 'present'
                    ? isNp
                      ? 'आज उपस्थित'
                      : 'Present today'
                    : slideOver==='leave'
                      ? (isNp?'आज स्वीकृत बिदामा':'On leave today')
                      : isNp
                        ? 'आज क्लक इन नगरेका'
                        : 'Not yet clocked in today'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {slideOver === 'present'
                    ? `${latestPresent.length} ${isNp ? 'कर्मचारी' : 'employees'}`
                    : `${(slideOver==='leave'?onLeaveList:absentList).length} ${isNp ? 'कर्मचारी' : 'employees'}`}
                </p>
              </div>
              <button
                onClick={() => setSlideOver(null)}
                className="rounded-md p-1.5 transition-colors hover:bg-slate-100"
              >
                <X className="h-4 w-4 text-slate-600" />
              </button>
            </div>
            <div className="border-b border-slate-100 px-5 py-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isNp ? 'नाम खोज्नुहोस्...' : 'Search by name...'}
                  className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                  autoFocus
                />
              </div>
            </div>
            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
              {slideOver === 'present' ? (
                filteredPresent.length === 0 ? (
                  <div className="py-12 text-center text-sm text-slate-400">
                    {isNp ? 'कोही भेटिएन' : 'No results found'}
                  </div>
                ) : (
                  filteredPresent.map((record) => (
                    <div
                      key={record.employee.id}
                      className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-slate-50"
                    >
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-emerald-50">
                        <span className="text-xs font-medium text-emerald-700">
                          {record.employee.firstName[0]}
                          {record.employee.lastName[0]}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-slate-900">
                          {record.employee.firstName} {record.employee.lastName}
                        </div>
                        <div className="text-xs text-slate-400">{record.employee.employeeId}</div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="text-xs font-medium text-emerald-600">
                          {formatTime(record.checkInTime)}
                        </div>
                        <div className="text-xs text-slate-400">
                          {record.checkOutTime
                            ? formatTime(record.checkOutTime)
                            : isNp
                              ? 'सक्रिय'
                              : 'Active'}
                        </div>
                      </div>
                    </div>
                  ))
                )
              ) : filteredAbsent.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400">
                  {isNp ? 'कोही भेटिएन' : 'No results found'}
                </div>
              ) : (
                filteredAbsent.map((emp) => (
                  <div
                    key={emp.id}
                    className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-slate-50"
                  >
                    <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${slideOver==='leave'?'bg-teal-50':'bg-rose-50'}`}>
                      <span className={`text-xs font-medium ${slideOver==='leave'?'text-teal-700':'text-rose-500'}`}>
                        {emp.firstName[0]}
                        {emp.lastName[0]}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-slate-900">
                        {emp.firstName} {emp.lastName}
                      </div>
                      <div className="text-xs text-slate-400">{emp.employeeId}</div>
                    </div>
                    <span className="shrink-0 text-xs text-slate-400">
                      {slideOver==='leave'?(isNp?'स्वीकृत बिदा':'Approved leave'):(isNp?'क्लक इन छैन':'Not clocked in')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </AdminLayout>
  )
}
