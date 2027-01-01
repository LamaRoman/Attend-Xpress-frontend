'use client'

import BSDatePicker from '@/components/BSDatePicker'

interface Props {
  value: string
  onChange: (value: string) => void
  isBs: boolean
  label: string
  isNp?: boolean
  allowClear?: boolean
}

const inputClass = 'min-w-0 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/30'

export function isCompleteAttendanceDateTime(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value) && Number.isFinite(new Date(value).getTime())
}

export default function AttendanceDateTimeInput({ value, onChange, isBs, label, isNp = false, allowClear = false }: Props) {
  if (!isBs) return <input type="datetime-local" aria-label={label} value={value} onChange={e => onChange(e.target.value)} className={inputClass} />

  const [date = '', time = ''] = value.split('T')
  return (
    <div className="min-w-0 space-y-1">
      <div className="grid min-w-0 grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-center gap-2">
        <BSDatePicker value={date} onChange={next => onChange(`${next}T${time}`)}
          numericBSOnly ariaLabel={isNp ? `${label} मिति (BS)` : `${label} date (BS)`} placeholder={isNp ? 'मिति छान्नुहोस्' : 'Select BS date'}/>
        <input type="time" aria-label={isNp ? `${label} समय` : `${label} time`} value={time} disabled={!date}
          onChange={e => onChange(`${date}T${e.target.value}`)} className={inputClass + ' disabled:bg-slate-50 disabled:text-slate-400'} />
      </div>
      {allowClear && value && <button type="button" onClick={() => onChange('')} className="text-xs font-medium text-slate-600 hover:text-teal-800">{isNp ? 'खाली गर्नुहोस्' : 'Clear entry'}</button>}
    </div>
  )
}
