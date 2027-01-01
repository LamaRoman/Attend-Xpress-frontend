'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/auth-context'
import { api } from '@/lib/api'
import BSDatePicker, { adToBS, bsToAD } from '@/components/BSDatePicker'
import AdminLayout from '@/components/AdminLayout'
import {
  Calendar,
  Plus,
  RefreshCw,
  Trash2,
  CheckCircle,
  AlertCircle,
  X,
  Sun,
  Star,
  Building,
  Download,
  Check,
  Briefcase,
  RotateCcw,
  Search,
  ChevronDown,
} from 'lucide-react'

interface Holiday {
  id: string
  name: string
  nameNepali: string | null
  date: string
  bsYear: number
  bsMonth: number
  bsDay: number
  type: 'PUBLIC_HOLIDAY' | 'RESTRICTED_HOLIDAY' | 'ORGANIZATION_HOLIDAY' | 'WORKING_DAY_OVERRIDE'
  isActive: boolean
  organizationId?: string | null
  isRecurring: boolean
  description: string | null
  alreadyImported?: boolean
  // Added by listHolidays — indicates this holiday has been overridden for this org
  isOverridden?: boolean
  overrideId?: string | null
}

const TYPE_CONFIG = {
  PUBLIC_HOLIDAY: {
    labelNp: 'सार्वजनिक बिदा',
    labelEn: 'Public holiday',
    icon: Sun,
    color: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  RESTRICTED_HOLIDAY: {
    labelNp: 'प्रतिबन्धित बिदा',
    labelEn: 'Restricted holiday',
    icon: Star,
    color: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  ORGANIZATION_HOLIDAY: {
    labelNp: 'संस्थागत बिदा',
    labelEn: 'Organization holiday',
    icon: Building,
    color: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  WORKING_DAY_OVERRIDE: {
    labelNp: 'कार्य दिन ओभरराइड',
    labelEn: 'Working day override',
    icon: Briefcase,
    color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
}

const BS_MONTHS = [
  'बैशाख',
  'जेठ',
  'असार',
  'श्रावण',
  'भाद्र',
  'आश्विन',
  'कार्तिक',
  'मंसिर',
  'पौष',
  'माघ',
  'फाल्गुन',
  'चैत्र',
]
const BS_MONTHS_EN = [
  'Baisakh',
  'Jestha',
  'Ashar',
  'Shrawan',
  'Bhadra',
  'Ashwin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
]

export default function HolidaysPage() {
  const { user, isLoading, language, calendarMode,historicalReadOnly } = useAuth()
  const isBs = calendarMode === 'NEPALI'
  const router = useRouter()
  const isNp = language === 'NEPALI'

  const currentBsYear = adToBS(new Date()).year

  const bsToDateStr = (y: number, m: number, d: number): string => {
    try {
      const ad = bsToAD(y, m, d)
      return `${ad.getFullYear()}-${String(ad.getMonth() + 1).padStart(2, '0')}-${String(ad.getDate()).padStart(2, '0')}`
    } catch {
      return ''
    }
  }

  const [holidays, setHolidays] = useState<Holiday[]>([])
  const [filterYear, setFilterYear] = useState(currentBsYear)
  const [filterMonth, setFilterMonth] = useState<number | undefined>(undefined)
  const [search, setSearch] = useState('')
  const [monthExpansion, setMonthExpansion] = useState<Record<string, boolean>>({})
  const [filterType, setFilterType] = useState<'ALL' | 'PUBLIC_HOLIDAY' | 'RESTRICTED_HOLIDAY' | 'ORGANIZATION_HOLIDAY' | 'WORKING_DAY'>('ALL')
  const [loadingList, setLoadingList] = useState(true)
  const [listError, setListError] = useState('')
  const listSequence = useRef(0)
  const [loadingMaster, setLoadingMaster] = useState(false)
  const [masterError, setMasterError] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [importing, setImporting] = useState(false)
  const [showAddModal, setShowAddModal] = useState(false)
  const [showImportModal, setShowImportModal] = useState(false)
  const [masterHolidays, setMasterHolidays] = useState<Holiday[]>([])
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null)

  const [form, setForm] = useState({
    name: '',
    bsYear: currentBsYear,
    bsMonth: 1,
    bsDay: 1,
    date: bsToDateStr(currentBsYear, 1, 1),
    type: 'ORGANIZATION_HOLIDAY' as Exclude<Holiday['type'], 'WORKING_DAY_OVERRIDE'>,
    description: '',
  })

  useEffect(() => {
    if (!isLoading && (!user || user.role !== 'ORG_ADMIN')) router.push('/login')
  }, [user, isLoading, router])

  const loadHolidays = useCallback(async () => {
    const request = ++listSequence.current
    setLoadingList(true)
    setListError('')
    let url = '/api/v1/holidays?bsYear=' + filterYear
    if (filterMonth) url += '&bsMonth=' + filterMonth
    const res = await api.get(url)
    if (request !== listSequence.current) return
    if (Array.isArray(res.data)) {
      setHolidays(res.data as Holiday[])
      setLastRefreshed(new Date())
    } else {
      setHolidays([])
      setListError(res.error?.message ?? 'Could not load holidays.')
    }
    setLoadingList(false)
  }, [filterYear, filterMonth])

  useEffect(() => {
    if (user?.role === 'ORG_ADMIN') loadHolidays()
  }, [user, filterYear, filterMonth, loadHolidays])

  const loadMasterHolidays = async () => {
    setLoadingMaster(true)
    setMasterError('')
    setMasterHolidays([])
    const res = await api.get('/api/v1/holidays/master?bsYear=' + filterYear)
    if (Array.isArray(res.data)) {
      setMasterHolidays(res.data as Holiday[])
    } else setMasterError(res.error?.message ?? 'Could not load master holidays.')
    setLoadingMaster(false)
  }

  const syncHolidays = async () => {
    setSyncing(true)
    setError('')
    const res = await api.post('/api/v1/holidays/sync', { bsYear: filterYear })
    if (res.error) {
      setError(res.error.message)
    } else {
      const d = res.data as any
      setSuccess(d.message || (isNp ? 'बिदाहरू सिंक गरियो' : 'Holidays synced'))
      loadHolidays()
      setTimeout(() => setSuccess(''), 3000)
    }
    setSyncing(false)
  }

  const openImportModal = async () => {
    setShowImportModal(true)
    await loadMasterHolidays()
  }

  const importMasterHolidays = async () => {
    setImporting(true)
    setError('')
    const res = await api.post('/api/v1/holidays/import', { bsYear: filterYear })
    if (res.error) {
      setError(res.error.message)
    } else {
      const d = res.data as { imported: number; skipped: number }
      setSuccess(
        isNp
          ? `${d.imported} बिदा आयात गरियो, ${d.skipped} पहिले नै छ`
          : `Imported ${d.imported} holidays, ${d.skipped} already exist`,
      )
      setShowImportModal(false)
      loadHolidays()
      setTimeout(() => setSuccess(''), 3000)
    }
    setImporting(false)
  }

  const addHoliday = async () => {
    if (!form.name || !form.date) {
      setError(isNp ? 'नाम र मिति आवश्यक छ' : 'Name and date are required')
      return
    }
    const res = await api.post('/api/v1/holidays', form)
    if (res.error) {
      setError(res.error.message)
    } else {
      setSuccess(isNp ? 'बिदा थपियो' : 'Holiday added')
      setShowAddModal(false)
      setForm({
        name: '',
        bsYear: currentBsYear,
        bsMonth: 1,
        bsDay: 1,
        date: bsToDateStr(currentBsYear, 1, 1),
        type: 'ORGANIZATION_HOLIDAY',
        description: '',
      })
      loadHolidays()
      setTimeout(() => setSuccess(''), 3000)
    }
  }

  const deleteHoliday = async (h: Holiday) => {
    const question = h.organizationId === null
      ? (isNp ? `"${h.name}" लाई यस संस्थामा मात्रै कार्य दिन बनाउने?` : `Make "${h.name}" a working day for this organization only?`)
      : (isNp ? `"${h.name}" हटाउने?` : `Remove "${h.name}" from this organization's holidays?`)
    if (!confirm(question)) return
    const res = await api.delete('/api/v1/holidays/' + h.id)
    if (res.error) {
      setError(res.error.message)
    } else {
      setSuccess((res.data as { message?: string } | undefined)?.message || (isNp ? 'बिदा हटाइयो' : 'Holiday removed'))
      loadHolidays()
      setTimeout(() => setSuccess(''), 3000)
    }
  }

  // Remove override — holiday becomes a day off again
  const removeOverride = async (overrideId: string, holidayName: string) => {
    if (
      !confirm(
        isNp
          ? `${holidayName} फेरि बिदा बनाउने?`
          : `Restore "${holidayName}" as a holiday (remove working day override)?`,
      )
    )
      return

    const res = await api.delete('/api/v1/holidays/' + overrideId)
    if (res.error) {
      setError(res.error.message)
    } else {
      setSuccess(isNp ? 'बिदा पुनर्स्थापित गरियो' : 'Holiday restored')
      loadHolidays()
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

  if (!user) return null

  const visibleHolidays = holidays.filter(h => {
    const query = search.trim().toLowerCase()
    const matchesSearch = !query || [h.name, h.nameNepali ?? '', h.description ?? '', BS_MONTHS_EN[h.bsMonth-1], `${h.bsYear}/${String(h.bsMonth).padStart(2,'0')}/${String(h.bsDay).padStart(2,'0')}`].join(' ').toLowerCase().includes(query)
    const matchesType = filterType === 'ALL' || (filterType === 'WORKING_DAY' ? h.isOverridden : h.type === filterType && !h.isOverridden)
    return matchesSearch && matchesType
  })
  const monthGroups = Array.from(new Set(visibleHolidays.map(h => h.bsMonth))).sort((a,b)=>a-b).map(month => ({
    month, items: visibleHolidays.filter(h => h.bsMonth === month).sort((a,b)=>a.bsDay-b.bsDay || a.name.localeCompare(b.name)),
  }))
  const todayBs = adToBS(new Date())
  const defaultMonth = filterYear === todayBs.year && monthGroups.some(g=>g.month===todayBs.month)
    ? todayBs.month : monthGroups[0]?.month
  const activeFilter = Boolean(filterMonth || search.trim() || filterType !== 'ALL')
  const monthKey = (month: number) => [filterYear, filterMonth ?? 0, filterType, search.trim().toLowerCase(), month].join(':')
  const isMonthOpen = (month: number) => monthExpansion[monthKey(month)] ?? (activeFilter || month === defaultMonth)
  const allMonthsOpen = monthGroups.length > 0 && monthGroups.every(g=>isMonthOpen(g.month))
  const toggleAllMonths = () => {
    const next = !allMonthsOpen
    setMonthExpansion(prev => ({...prev, ...Object.fromEntries(monthGroups.map(g=>[monthKey(g.month),next]))}))
  }
  const exceptionCount = holidays.filter(h => h.isOverridden).length
  const formatHolidayDate = (h: Holiday) => `${h.bsYear}/${String(h.bsMonth).padStart(2,'0')}/${String(h.bsDay).padStart(2,'0')}`
  const openAddHoliday = () => {
    const today = adToBS(new Date())
    const month = filterMonth ?? (filterYear === today.year ? today.month : 1)
    const day = filterYear === today.year && month === today.month ? today.day : 1
    setForm({ name: '', bsYear: filterYear, bsMonth: month, bsDay: day, date: bsToDateStr(filterYear,month,day), type: 'ORGANIZATION_HOLIDAY', description: '' })
    setError('')
    setShowAddModal(true)
  }

  // Group master holidays by month for import modal
  const groupedMaster: Record<number, Holiday[]> = {}
  masterHolidays.forEach((h) => {
    if (!groupedMaster[h.bsMonth]) groupedMaster[h.bsMonth] = []
    groupedMaster[h.bsMonth].push(h)
  })

  const newHolidaysCount = masterHolidays.filter((h) => !h.alreadyImported).length

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-4">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              {isNp ? 'बिदा व्यवस्थापन' : 'Holiday management'}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {isNp
                ? 'सार्वजनिक र संस्थागत बिदाहरू व्यवस्थापन'
                : 'Manage public and organization holidays'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {lastRefreshed && (
              <span className="text-xs text-slate-400">
                {isNp ? 'पछिल्लो अपडेट:' : 'Updated'}{' '}
                {lastRefreshed.toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </span>
            )}
            <button
              onClick={loadHolidays}
              disabled={syncing || loadingList}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {isNp ? 'रिफ्रेश' : 'Refresh'}
            </button>
            <button disabled={historicalReadOnly} onClick={openAddHoliday} className="inline-flex items-center gap-2 rounded-lg ax-primary px-4 py-2 text-sm font-semibold">
              <Plus className="h-4 w-4"/>{isNp ? 'बिदा थप्नुहोस्' : 'Add holiday'}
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

        {/* One compact register: filtered year, organization-only changes, full date and status. */}
        <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{isNp ? 'बिदा सूची' : 'Holiday register'}</h2>
                <p className="mt-0.5 text-sm text-slate-600">{isNp ? 'वार्षिक सार्वजनिक र संस्थागत बिदाहरू' : 'Public and organization holidays by BS year'}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button disabled={historicalReadOnly} onClick={openImportModal} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-teal-800 hover:bg-teal-50">
                  <Download className="h-4 w-4"/>{isNp ? 'मास्टर आयात' : 'Import master'}
                </button>
                <button onClick={syncHolidays} disabled={historicalReadOnly||syncing} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-teal-800 hover:bg-teal-50 disabled:opacity-50">
                  <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`}/>{isNp ? 'नेपाल बिदा सिंक' : 'Sync Nepal'}
                </button>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <div className="relative min-w-0 flex-1 basis-48">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/>
                <input aria-label={isNp ? 'बिदा खोज्नुहोस्' : 'Search holidays'} placeholder={isNp ? 'बिदा वा मिति खोज्नुहोस्' : 'Search holiday or date'} value={search} onChange={e=>setSearch(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 pl-9 text-sm"/>
              </div>
              <select aria-label="BS year" value={filterYear} onChange={e=>setFilterYear(Number(e.target.value))} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                {Array.from({length:Math.max(6,currentBsYear-2080+3)},(_,i)=>2080+i).map(y=><option key={y} value={y}>{y} BS</option>)}
              </select>
              <select aria-label="Month" value={filterMonth||''} onChange={e=>setFilterMonth(e.target.value?Number(e.target.value):undefined)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                <option value="">{isNp?'सबै महिना':'All months'}</option>
                {BS_MONTHS.map((m,i)=><option key={i} value={i+1}>{isNp?m:BS_MONTHS_EN[i]}</option>)}
              </select>
              <select aria-label="Holiday type" value={filterType} onChange={e=>setFilterType(e.target.value as typeof filterType)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                <option value="ALL">{isNp?'सबै प्रकार':'All types'}</option>
                <option value="PUBLIC_HOLIDAY">{isNp?'सार्वजनिक':'Public'}</option>
                <option value="RESTRICTED_HOLIDAY">{isNp?'प्रतिबन्धित':'Restricted'}</option>
                <option value="ORGANIZATION_HOLIDAY">{isNp?'संस्थागत':'Organization'}</option>
                <option value="WORKING_DAY">{isNp?'कार्य दिन':'Working day exceptions'}</option>
              </select>
            </div>
            {!loadingList && !listError && <p aria-live="polite" className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-slate-600">
              <span><strong className="text-slate-900">{holidays.length}</strong> {isNp?'प्रविष्टि':'entries'}</span>
              <span aria-hidden="true">·</span><span><strong className="text-slate-900">{holidays.length-exceptionCount}</strong> {isNp?'बिदा प्रविष्टि':'holiday entries'}</span>
              <span aria-hidden="true">·</span><span><strong className="text-slate-900">{exceptionCount}</strong> {isNp?'कार्य दिन अपवाद':'working-day exceptions'}</span>
              {(search || filterType !== 'ALL') && <><span aria-hidden="true">·</span><span>{visibleHolidays.length} {isNp?'नतिजा':'matching'}</span></>}
              {monthGroups.length > 1 && <button type="button" onClick={toggleAllMonths} className="ml-auto text-xs font-semibold text-teal-800 hover:underline">{allMonthsOpen ? (isNp?'सबै बन्द गर्नुहोस्':'Collapse all') : (isNp?'सबै खोल्नुहोस्':'Expand all')}</button>}
            </p>}
          </div>
          {loadingList ? <div role="status" className="p-8 text-center text-sm text-slate-600">{isNp?'लोड हुँदैछ…':'Loading holidays…'}</div> :
           listError ? <div role="alert" className="p-5 text-sm text-rose-700">{listError} <button onClick={loadHolidays} className="font-semibold underline">Retry</button></div> :
           visibleHolidays.length === 0 ? <div className="px-4 py-8 text-center">
              <Calendar className="mx-auto mb-3 h-7 w-7 text-teal-700"/>
              <h3 className="text-base font-semibold text-slate-900">{holidays.length ? (isNp?'कुनै नतिजा छैन':'No matching holidays') : (isNp?'कुनै बिदा छैन':'No holidays')}</h3>
              <p className="mt-1 text-sm text-slate-600">{holidays.length ? (isNp?'फिल्टर परिवर्तन गर्नुहोस्':'Try a different search or filter.') : (isNp?'मास्टरबाट आयात गर्नुहोस् वा नयाँ थप्नुहोस्':'Import master holidays or add a holiday for this year.')}</p>
            </div> :
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="ax-table-heading border-b border-slate-200"><tr>
                  <th scope="col" className="px-4 py-3">{isNp?'मिति (BS)':'Date (BS)'}</th>
                  <th scope="col" className="px-4 py-3">{isNp?'बिदा':'Holiday'}</th>
                  <th scope="col" className="px-4 py-3">{isNp?'प्रकार':'Type'}</th>
                  <th scope="col" className="px-4 py-3">{isNp?'स्थिति':'Status'}</th>
                  <th scope="col" className="px-4 py-3 text-right">{isNp?'कार्य':'Actions'}</th>
                </tr></thead>
                {monthGroups.map(({month,items})=>{
                  const expanded = isMonthOpen(month)
                  const monthName = isNp ? BS_MONTHS[month-1] : BS_MONTHS_EN[month-1]
                  const currentMonth = filterYear===todayBs.year && month===todayBs.month
                  return <tbody key={month} className="divide-y divide-slate-100 border-b border-slate-200 last:border-b-0">
                    <tr><td colSpan={5} className="p-0">
                      <button type="button" aria-expanded={expanded}
                        onClick={()=>setMonthExpansion(prev=>({...prev,[monthKey(month)]:!expanded}))}
                        className={`ax-row flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-semibold text-slate-800 ${expanded ? 'bg-[#edf7f3]' : 'bg-white'}`}>
                        <ChevronDown className={`h-4 w-4 shrink-0 text-teal-700 transition-transform ${expanded?'':'-rotate-90'}`}/>
                        <span>{monthName} <span className="ml-1 text-slate-500">({items.length})</span></span>
                        {currentMonth && <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs font-medium text-teal-800">{isNp?'हालको महिना':'Current month'}</span>}
                      </button>
                    </td></tr>
                  {expanded && items.map(h=>{
                    const cfg=TYPE_CONFIG[h.type]
                    return <tr key={h.id} className="transition-colors hover:bg-[#e3f2ee] focus-within:bg-[#e3f2ee]">
                      <td className="whitespace-nowrap px-4 py-2.5"><span className="font-semibold tabular-nums text-slate-900">{formatHolidayDate(h)}</span>{!isBs && <div className="mt-0.5 text-xs text-slate-600">{new Date(h.date).toLocaleDateString('en-GB')}</div>}</td>
                      <td className="px-4 py-2.5"><span className="font-semibold text-slate-900">{isNp&&h.nameNepali?h.nameNepali:h.name}</span>{h.description&&<div className="mt-0.5 max-w-md text-xs text-slate-600">{h.description}</div>}{h.organizationId===null&&<div className="mt-0.5 text-xs text-slate-500">{isNp?'राष्ट्रिय पात्रो':'National calendar'}</div>}</td>
                      <td className="px-4 py-2.5"><span className={`inline-flex whitespace-nowrap items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${cfg.color}`}><cfg.icon className="h-3.5 w-3.5"/>{isNp?cfg.labelNp:cfg.labelEn}</span></td>
                      <td className="whitespace-nowrap px-4 py-2.5"><span className={`inline-flex items-center gap-1.5 text-sm font-medium ${h.isOverridden?'text-teal-800':'text-slate-700'}`}><span className={`h-2 w-2 rounded-full ${h.isOverridden?'bg-teal-600':'bg-rose-400'}`}/>{h.isOverridden?(isNp?'कार्य दिन':'Working day'):(isNp?'बिदा':'Holiday')}</span></td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right">
                        {h.isOverridden && h.overrideId && <button disabled={historicalReadOnly} onClick={()=>removeOverride(h.overrideId!,h.name)} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100" title="Restore as holiday" aria-label={`Restore ${h.name} as holiday`}><RotateCcw className="h-4 w-4"/>{isNp?'पुनर्स्थापित':'Restore'}</button>}
                        {!h.isOverridden && <button disabled={historicalReadOnly} onClick={()=>deleteHoliday(h)} className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold ${h.organizationId===null?'text-teal-800 hover:bg-teal-100':'text-rose-700 hover:bg-rose-50'}`} aria-label={h.organizationId===null?`Make ${h.name} a working day`:`Remove ${h.name}`}>{h.organizationId===null?<Briefcase className="h-4 w-4"/>:<Trash2 className="h-4 w-4"/>}{h.organizationId===null?(isNp?'कार्य दिन बनाउनुहोस्':'Make working day'):(isNp?'हटाउनुहोस्':'Remove')}</button>}
                      </td>
                    </tr>
                  })}
                  </tbody>
                })}
              </table>
            </div>}
        </section>
      </div>

      {/* Import from Master Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 p-4">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {isNp ? 'मास्टर बिदा आयात गर्नुहोस्' : 'Import master holidays'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isNp ? `बि.सं. ${filterYear} को लागि` : `For BS ${filterYear}`}
                </p>
              </div>
              <button
                onClick={() => setShowImportModal(false)}
                className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {loadingMaster ? <div role="status" className="p-8 text-center text-sm text-slate-600">Loading master holidays…</div> :
            masterError ? <div role="alert" className="p-5 text-sm text-rose-700">{masterError} <button onClick={loadMasterHolidays} className="font-semibold underline">Retry</button></div> :
            masterHolidays.length === 0 ? (
              <div className="p-12 text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-xl bg-slate-100">
                  <Calendar className="h-8 w-8 text-slate-400" />
                </div>
                <h3 className="mb-1 text-sm font-semibold text-slate-900">
                  {isNp ? 'कुनै मास्टर बिदा उपलब्ध छैन' : 'No master holidays available'}
                </h3>
                <p className="text-xs text-slate-500">
                  {isNp
                    ? `सुपर एडमिनले बि.सं. ${filterYear} को लागि बिदा थपेको छैन`
                    : `Super admin hasn't added holidays for BS ${filterYear}`}
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-5 py-3">
                  <div className="text-xs text-slate-600">
                    <span className="font-medium text-slate-900">{masterHolidays.length}</span>{' '}
                    {isNp ? 'बिदाहरू उपलब्ध' : 'holidays available'}
                  </div>
                  {newHolidaysCount > 0 && (
                    <div className="flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1">
                      <CheckCircle className="h-3.5 w-3.5 text-emerald-600" />
                      <span className="text-[10px] font-medium text-emerald-700">
                        {newHolidaysCount} {isNp ? 'नयाँ' : 'new'}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto p-4">
                  {Object.entries(groupedMaster)
                    .sort(([a], [b]) => Number(a) - Number(b))
                    .map(([month, items]) => (
                      <div
                        key={month}
                        className="overflow-hidden rounded-lg border border-slate-200"
                      >
                        <div className="ax-table-heading border-b border-slate-200 px-4 py-2">
                          <h4 className="text-xs font-semibold text-slate-900">
                            {isNp ? BS_MONTHS[Number(month) - 1] : BS_MONTHS_EN[Number(month) - 1]}
                          </h4>
                        </div>
                        <div className="divide-y divide-slate-100">
                          {items.map((h) => {
                            const cfg = TYPE_CONFIG[h.type]
                            return (
                              <div
                                key={h.id}
                                className={`ax-row flex items-center justify-between gap-2 p-3 ${h.alreadyImported ? 'bg-slate-50' : 'bg-white'}`}
                              >
                                <div className="flex items-center gap-3">
                                  <div className="flex h-9 w-9 flex-col items-center justify-center rounded-lg border border-slate-200 bg-white">
                                    <span className="text-[10px] text-slate-500">
                                      {String(h.bsMonth).padStart(2,'0')}/{String(h.bsDay).padStart(2,'0')}
                                    </span>
                                  </div>
                                  <div>
                                    <div className="text-xs font-medium text-slate-900">
                                      {isNp && h.nameNepali ? h.nameNepali : h.name}
                                    </div>
                                    <span
                                      className={
                                        'mt-1 inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium ' +
                                        cfg.color
                                      }
                                    >
                                      <cfg.icon className="h-2.5 w-2.5" />
                                      {isNp ? cfg.labelNp : cfg.labelEn}
                                    </span>
                                  </div>
                                </div>
                                {h.alreadyImported && (
                                  <div className="flex items-center gap-1 text-[10px] text-emerald-600">
                                    <Check className="h-3.5 w-3.5" />
                                    <span>{isNp ? 'पहिले नै छ' : 'Imported'}</span>
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    ))}
                </div>

                <div className="border-t border-slate-100 bg-slate-50 px-5 py-4">
                  <div className="flex gap-3">
                    <button
                      onClick={() => setShowImportModal(false)}
                      className="flex-1 rounded-lg border border-slate-200 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-white"
                    >
                      {isNp ? 'रद्द' : 'Cancel'}
                    </button>
                    <button
                      onClick={importMasterHolidays}
                      disabled={importing || newHolidaysCount === 0}
                      className="flex-1 rounded-lg ax-primary py-2 text-xs font-medium text-white transition-colors disabled:opacity-50"
                    >
                      {importing
                        ? isNp
                          ? 'आयात गर्दै...'
                          : 'Importing...'
                        : newHolidaysCount === 0
                          ? isNp
                            ? 'सबै आयात भयो'
                            : 'All imported'
                          : isNp
                            ? `${newHolidaysCount} आयात गर्नुहोस्`
                            : `Import ${newHolidaysCount}`}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Add Holiday Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-teal-50 p-1.5">
                  <Plus className="h-4 w-4 text-slate-600" />
                </div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {isNp ? 'नयाँ बिदा' : 'Add holiday'}
                </h2>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              {error && <p role="alert" className="rounded-lg bg-rose-50 p-2 text-sm text-rose-700">{error}</p>}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  {isNp ? 'नाम' : 'Holiday name'}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  aria-label="Holiday name" value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">{isNp ? 'मिति' : isBs ? 'Holiday date (BS)' : 'Holiday date (AD)'}</label>
                {isBs ? <BSDatePicker value={form.date} numericBSOnly ariaLabel="Holiday date (BS)" onChange={val=>{
                  const [y,m,d]=val.split('-').map(Number)
                  const bs=adToBS(new Date(y,m-1,d))
                  setForm({...form,date:val,bsYear:bs.year,bsMonth:bs.month,bsDay:bs.day})
                }}/> : <input type="date" aria-label="Holiday date (AD)" value={form.date} onChange={e=>{
                  const val=e.target.value
                  if(!val)return
                  const [y,m,d]=val.split('-').map(Number)
                  const bs=adToBS(new Date(y,m-1,d))
                  setForm({...form,date:val,bsYear:bs.year,bsMonth:bs.month,bsDay:bs.day})
                }} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"/>}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  {isNp ? 'प्रकार' : 'Type'}
                </label>
                <select
                  aria-label="Holiday type for new holiday" value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value as Exclude<Holiday['type'], 'WORKING_DAY_OVERRIDE'> })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                >
                  <option value="PUBLIC_HOLIDAY">
                    {isNp ? 'सार्वजनिक बिदा' : 'Public holiday'}
                  </option>
                  <option value="RESTRICTED_HOLIDAY">
                    {isNp ? 'प्रतिबन्धित बिदा' : 'Restricted holiday'}
                  </option>
                  <option value="ORGANIZATION_HOLIDAY">
                    {isNp ? 'संस्थागत बिदा' : 'Organization holiday'}
                  </option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  {isNp ? 'विवरण' : 'Description'}
                </label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 rounded-lg border border-slate-200 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
                >
                  {isNp ? 'रद्द' : 'Cancel'}
                </button>
                <button
                  onClick={addHoliday}
                  className="flex-1 rounded-lg ax-primary py-2 text-xs font-medium text-white transition-colors"
                >
                  {isNp ? 'बिदा थप्नुहोस्' : 'Add holiday'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  )
}
