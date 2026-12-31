'use client'
import { useState, useEffect } from 'react'
import { useAuth } from '@/contexts/auth-context'
import { api } from '@/lib/api'
import { useRouter } from 'next/navigation'
import AccountantLayout from '@/components/AccountantLayout'
import { adToBS, BS_MONTHS_EN } from '@/components/BSDatePicker'
import {
  Clock,
  FileText,
  CreditCard,
  CalendarDays,
  AlertTriangle,
  ArrowRight,
  CheckCircle,
} from 'lucide-react'

export default function AccountantDashboard() {
  const { user, language, features, calendarMode } = useAuth()
  const router = useRouter()
  const isNp = language === 'NEPALI'
  const [autoClosedCount, setAutoClosedCount] = useState<number | null>(null)
  const [attendanceError,setAttendanceError]=useState('')

  useEffect(() => {
    async function fetchPending() {
      try {
        const res = await api.get('/api/v1/attendance?status=AUTO_CLOSED&limit=50&offset=0')
        if(res.error || !res.data){setAttendanceError(res.error?.message ?? 'Unable to load attendance');return}
        const records = (res.data as any)?.records || []
        const unreviewed = records.filter((r: any) => !r.reviewedByAccountant)
        setAutoClosedCount(unreviewed.length)
      } catch {
        setAttendanceError('Unable to load attendance')
      }
    }
    fetchPending()
  }, [])

  const now = new Date()
  const bs = adToBS(now)
  const dateLabel = calendarMode==='NEPALI' ? `${BS_MONTHS_EN[bs.month-1]} ${bs.day}, ${bs.year} B.S.` : now.toLocaleDateString(isNp ? 'ne-NP' : 'en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  const quickLinks = [
    {
      label: isNp ? 'उपस्थिति' : 'Attendance',
      desc: isNp ? 'AUTO_CLOSED रेकर्ड सच्याउनुहोस्' : 'Review attendance requiring checkout correction',
      icon: Clock,
      color: 'bg-blue-50 text-blue-600',
      path: '/accountant/attendance',
      badge: autoClosedCount !== null && autoClosedCount > 0 ? autoClosedCount : null,
    },
    {
      label: isNp ? 'प्रतिवेदन' : 'Reports',
      desc: isNp ? 'मासिक र वार्षिक तलब प्रतिवेदन' : 'Monthly and annual payroll reports',
      icon: FileText,
      color: 'bg-purple-50 text-purple-600',
      path: '/accountant/reports',
      badge: null,
    },
    {
      label: isNp ? 'तलब' : 'Payroll',
      desc: isNp ? 'तलब रेकर्ड हेर्नुहोस्' : 'View payroll records',
      icon: CreditCard,
      color: 'bg-emerald-50 text-emerald-600',
      path: '/payroll',
      badge: null,
    },
    {
      label: isNp ? 'बिदा' : 'Leaves',
      desc: isNp ? 'कर्मचारी बिदा अनुरोध' : 'Employee leave requests',
      icon: CalendarDays,
      color: 'bg-orange-50 text-orange-600',
      path: '/leaves',
      badge: null,
    },
  ].filter(link=> link.path==='/payroll'?features.payroll:link.path==='/leaves'?features.leave:link.path==='/accountant/reports'?features.reports:true)

  return (
    <AccountantLayout>
      <div className="space-y-4">
        {/* Welcome header */}
        <div className="flex items-center justify-between">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-teal-700">{user?.organization?.name}</p><h1 className="text-2xl font-bold text-slate-900">
              {isNp ? 'नमस्ते,' : 'Hello,'} {user?.firstName}
            </h1>
            <p className="mt-1 text-sm text-slate-500">{dateLabel}</p>
          </div>
        </div>

        {attendanceError&&<p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">{attendanceError}</p>}
        {/* AUTO_CLOSED alert */}
        {autoClosedCount !== null && autoClosedCount > 0 && (
          <div
            onClick={() => router.push('/accountant/attendance')}
            className="flex cursor-pointer items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 transition-colors hover:bg-amber-100"
          >
            <div className="shrink-0 rounded-lg bg-amber-100 p-2">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-amber-900">
                {isNp
                  ? `${autoClosedCount} AUTO_CLOSED रेकर्डहरू सच्याउन बाँकी`
                  : `${autoClosedCount} AUTO_CLOSED record${autoClosedCount === 1 ? '' : 's'} need checkout correction`}
              </p>
              <p className="mt-0.5 text-xs text-amber-700">
                {isNp
                  ? 'क्लिक गर्नुहोस् र चेकआउट समय अपडेट गर्नुहोस्'
                  : 'Click to review and update checkout times'}
              </p>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-amber-500" />
          </div>
        )}

        {autoClosedCount === 0 && (
          <div className="flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 p-3">
            <div className="shrink-0 rounded-lg bg-green-100 p-2">
              <CheckCircle className="h-5 w-5 text-green-600" />
            </div>
            <p className="text-sm font-medium text-green-800">
              {isNp ? 'सबै उपस्थिति रेकर्डहरू ठीक छन्' : 'No unreviewed auto-closed attendance records found'}
            </p>
          </div>
        )}

        {/* Quick links */}
        <div>
          <h2 className="mb-3 text-sm font-medium text-slate-500">
            {isNp ? 'द्रुत पहुँच' : 'Quick access'}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {quickLinks.map((link) => (
              <button
                key={link.path}
                onClick={() => router.push(link.path)}
                className="ax-row flex cursor-pointer items-center gap-3 rounded-xl text-left border border-slate-200 bg-white p-3 transition-all hover:border-teal-300"
              >
                <div className={`shrink-0 rounded-lg p-2 ${link.color}`}>
                  <link.icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">{link.label}</p>
                    {link.badge && (
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                        {link.badge}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{link.desc}</p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-300" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </AccountantLayout>
  )
}
