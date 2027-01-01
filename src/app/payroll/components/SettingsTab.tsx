'use client'

import { useState } from 'react'

import {
  Copy,
  Calculator,
  Info,
  ChevronDown,
  Banknote,
  Shield,
  Heart,
  Briefcase,
  Building,
  Users,
} from 'lucide-react'
import { PaySettings, LiveCalculation, Allowance } from '../types'
import { fmt } from '../utils'
import AllowanceEditor from './AllowanceEditor'

interface Props {
  isNp: boolean
  users: any[]
  allPaySettings: Record<string, any>
  selectedUser: string
  form: PaySettings
  hasUnsavedChanges: boolean
  liveCalculation: LiveCalculation
  tdsSlabs: any
  showTdsInfo: boolean
  showCopyDropdown: boolean
  saving: boolean
  /**
   * Super-admin-controlled, per-org availability of each statutory deduction.
   * When a flag is false, the corresponding card is hidden entirely (rule:
   * no dead UI) and the per-employee enabled flag in `form` is silently
   * ignored both client- and server-side.
   */
  orgStatutory: { ssf: boolean; cit: boolean; tds: boolean }
  /** Whether the current user can edit allowances (ORG_ADMIN / BRANCH_ADMIN). */
  canEdit: boolean
  onSelectUser: (id: string) => void
  onFormChange: (f: PaySettings) => void
  onSave: () => void
  onCancel: () => void
  onCopyFrom: (sourceId: string) => void
  onSetShowTdsInfo: (v: boolean) => void
  onSetShowCopyDropdown: (v: boolean) => void
  /** Fired after an allowance add/edit/delete so the parent refreshes the live preview. */
  onAllowancesChanged: (list: Allowance[]) => void
}

export default function SettingsTab({
  isNp,
  users,
  allPaySettings,
  selectedUser,
  form,
  hasUnsavedChanges,
  liveCalculation,
  tdsSlabs,
  showTdsInfo,
  showCopyDropdown,
  saving,
  orgStatutory,
  canEdit,
  onSelectUser,
  onFormChange,
  onSave,
  onCancel,
  onCopyFrom,
  onSetShowTdsInfo,
  onSetShowCopyDropdown,
  onAllowancesChanged,
}: Props) {
  const [employeeSearch, setEmployeeSearch] = useState('')
  const visibleUsers = users.filter(u => [u.firstName, u.lastName, u.employeeId].join(' ').toLowerCase().includes(employeeSearch.trim().toLowerCase()))
  const setField = (key: keyof PaySettings, val: any) => onFormChange({ ...form, [key]: val })

  const numField = (key: keyof PaySettings, e: React.ChangeEvent<HTMLInputElement>) =>
    setField(key, e.target.value === '' ? 0 : Number(e.target.value))

  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(240px,1fr)_minmax(0,2fr)]">
      {/* ── Employee list ── */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-4 py-3">
          <h3 className="text-base font-semibold text-slate-900">
            {isNp ? 'कर्मचारीहरू' : 'Employees'} <span className="ml-1 text-sm text-slate-500">({users.length})</span>
          </h3>
          <input aria-label={isNp ? 'कर्मचारी खोज्नुहोस्' : 'Search employees'} value={employeeSearch} onChange={e => setEmployeeSearch(e.target.value)} placeholder={isNp ? 'नाम वा आईडी' : 'Search name or ID'} className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"/>
        </div>
        <div className="max-h-[70vh] divide-y divide-slate-100 overflow-y-auto">
          {visibleUsers.map((u: any) => (
            <button
              key={u.id}
              onClick={() => onSelectUser(u.id)}
              aria-pressed={selectedUser === u.id}
              className={`ax-row w-full border-l-2 px-3 py-2.5 text-left ${
                selectedUser === u.id ? 'border-teal-700 bg-[#dbeee9]' : 'border-transparent'
              }`}
            >
              <div className="text-sm font-medium text-slate-900">
                {u.firstName} {u.lastName}
              </div>
              <div className="mt-0.5 text-xs text-slate-400">{u.employeeId}</div>
              {allPaySettings[u.id] && (
                <span className="mt-1 inline-flex items-center rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600">
                  ✓ {isNp ? 'कन्फिगर' : 'Configured'}
                </span>
              )}
            </button>
          ))}
          {visibleUsers.length === 0 && (
            <div className="p-8 text-center text-sm text-slate-400">
              {isNp ? 'कुनै कर्मचारी भेटिएन' : 'No matching employees'}
            </div>
          )}
        </div>
      </div>

      {/* ── Settings form ── */}
      <div className="min-w-0 space-y-4">
        {selectedUser ? (
          <>
            {/* Copy from another employee */}
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Copy className="h-4 w-4 text-blue-600" />
                  <span className="text-sm font-medium text-blue-900">
                    {isNp
                      ? 'अर्को कर्मचारीबाट प्रतिलिपि गर्नुहोस्'
                      : 'Copy settings from another employee'}
                  </span>
                </div>
                <div className="relative">
                  <button
                    onClick={() => onSetShowCopyDropdown(!showCopyDropdown)}
                    className="flex items-center gap-2 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-50"
                  >
                    {isNp ? 'छान्नुहोस्' : 'Select'}
                    <ChevronDown className="h-3 w-3" />
                  </button>
                  {showCopyDropdown && (
                    <div className="absolute right-0 top-full z-10 mt-1 max-h-[300px] min-w-[200px] overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                      {users
                        .filter((u) => u.id !== selectedUser && allPaySettings[u.id])
                        .map((u) => (
                          <button
                            key={u.id}
                            onClick={() => onCopyFrom(u.id)}
                            className="w-full px-4 py-2 text-left text-sm transition-colors hover:bg-slate-50"
                          >
                            <div className="font-medium text-slate-900">
                              {u.firstName} {u.lastName}
                            </div>
                            <div className="text-xs text-slate-400">{u.employeeId}</div>
                          </button>
                        ))}
                      {users.filter((u) => u.id !== selectedUser && allPaySettings[u.id]).length ===
                        0 && (
                        <div className="px-4 py-3 text-center text-xs text-slate-400">
                          {isNp ? 'कुनै पनि अन्य कन्फिगर छैन' : 'No other configured employees'}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Live calculation preview */}
            <div className="rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-blue-50 p-4">
              <div className="mb-3 flex items-center gap-2">
                <Calculator className="h-4 w-4 text-emerald-600" />
                <span className="text-sm font-semibold text-emerald-900">
                  {isNp ? 'अनुमानित मासिक गणना' : 'Estimated monthly calculation'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <div className="rounded-lg bg-white/70 p-2">
                  <div className="text-[10px] uppercase text-slate-500">
                    {isNp ? 'कुल आम्दानी' : 'Gross'}
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    Rs. {fmt(liveCalculation.gross)}
                  </div>
                </div>
                {orgStatutory.ssf && (
                  <div className="rounded-lg bg-white/70 p-2">
                    <div className="text-[10px] uppercase text-slate-500">SSF</div>
                    <div className="text-sm font-bold text-rose-600">
                      Rs. {fmt(liveCalculation.employeeSsf)}
                    </div>
                    <div className="text-[9px] text-slate-400">({form.employeeSsfRate}%)</div>
                  </div>
                )}
                {orgStatutory.tds && (
                  <div className="rounded-lg bg-white/70 p-2">
                    <div className="text-[10px] uppercase text-slate-500">TDS</div>
                    <div className="text-sm font-bold text-rose-600">
                      {Number.isFinite(liveCalculation.tds) ? 'Rs. ' + fmt(liveCalculation.tds) : 'Unavailable'}
                    </div>
                  </div>
                )}
                <div className="rounded-lg bg-white/70 p-2">
                  <div className="text-[10px] font-semibold uppercase text-emerald-600">
                    {isNp ? 'खुद तलब' : 'Net'}
                  </div>
                  <div className="text-base font-bold text-emerald-700">
                    {Number.isFinite(liveCalculation.net) ? 'Rs. ' + fmt(liveCalculation.net) : 'Unavailable'}
                  </div>
                </div>
              </div>
              <div className="mt-2 flex items-center gap-1 text-[10px] text-slate-500">
                <Info className="h-3 w-3" />
                <span>
                  {isNp
                    ? 'यो एक अनुमान हो। वास्तविक गणनामा उपस्थिति र ओभरटाइम समावेश हुनेछ।'
                    : 'Estimate only — actual calculation includes attendance & overtime.'}
                </span>
              </div>
            </div>

            {orgStatutory.tds && form.tdsEnabled && !tdsSlabs && <p role="status" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Verified tax rates are unavailable. The tax and net-pay estimate will appear after rates load.</p>}
            {/* TDS slabs (collapsible) */}
            {tdsSlabs && orgStatutory.tds && (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <button
                  onClick={() => onSetShowTdsInfo(!showTdsInfo)}
                  className="flex w-full items-center justify-between px-4 py-3 transition-colors hover:bg-slate-50"
                >
                  <div className="flex items-center gap-2">
                    <Info className="h-4 w-4 text-slate-400" />
                    <span className="text-sm font-medium text-slate-700">
                      {isNp
                        ? `कर स्ल्याब (FY ${tdsSlabs.fiscalYear})`
                        : `Tax slabs (FY ${tdsSlabs.fiscalYear})`}
                    </span>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-400 transition-transform ${showTdsInfo ? 'rotate-180' : ''}`}
                  />
                </button>
                {showTdsInfo && (
                  <div className="border-t border-slate-100 px-4 pb-4 pt-3">
                    <div className="mb-3 grid grid-cols-2 gap-3">
                      <div className="text-xs">
                        <span className="text-slate-400">{isNp ? 'अविवाहित' : 'Unmarried'}:</span>{' '}
                        <span className="font-medium text-slate-700">
                          Rs. {tdsSlabs.unmarriedFirstSlab?.toLocaleString('en-IN')} @{' '}
                          {tdsSlabs.firstSlabRate}%
                        </span>
                      </div>
                      <div className="text-xs">
                        <span className="text-slate-400">{isNp ? 'विवाहित' : 'Married'}:</span>{' '}
                        <span className="font-medium text-slate-700">
                          Rs. {tdsSlabs.marriedFirstSlab?.toLocaleString('en-IN')} @{' '}
                          {tdsSlabs.firstSlabRate}%
                        </span>
                      </div>
                    </div>
                    <div className="space-y-1">
                      {tdsSlabs.slabs?.map((slab: any, i: number) => (
                        <div
                          key={i}
                          className="flex items-center justify-between border-b border-slate-50 py-1 text-xs last:border-0"
                        >
                          <span className="text-slate-500">{slab.label}</span>
                          <span className="font-medium text-slate-700">
                            {slab.limit === 0
                              ? isNp
                                ? 'बाँकी'
                                : 'Remaining'
                              : 'Rs. ' + slab.limit.toLocaleString('en-IN')}{' '}
                            → {slab.rate}%
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="mt-2 text-[10px] text-slate-400">
                      {isNp ? 'सुपर एडमिनद्वारा व्यवस्थित' : 'Managed by Super Admin'}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* ── Salary details ── */}
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Banknote className="h-4 w-4 text-slate-600" />
                {isNp ? 'तलब विवरण' : 'Salary details'}
              </h3>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
                {(
                  [
                    ['basicSalary', isNp ? 'आधारभूत तलब' : 'Basic salary'],
                    ['overtimeRatePerHour', isNp ? 'ओभरटाइम दर/घण्टा' : 'OT rate/hour'],
                  ] as [keyof PaySettings, string][]
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className="mb-1 block text-xs font-medium text-slate-500">{label}</label>
                    <div className="relative">
                      <input
                        type="number"
                        value={(form as any)[key]}
                        onChange={(e) => numField(key, e)}
                        onFocus={(e) => e.target.select()}
                        min="0"
                        step="0.01"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-8 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                        Rs.
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* ── Dynamic allowances ── */}
            <AllowanceEditor
              userId={selectedUser}
              isNp={isNp}
              canEdit={canEdit}
              onChanged={onAllowancesChanged}
            />

            {/* ── Statutory deductions ──
                The whole card is hidden when the super admin has not made any
                statutory deduction available to this org. Individual blocks
                are hidden the same way. There is no read-only or "disabled
                with hint" state — the org admin should not see options they
                cannot control. */}
            {(orgStatutory.ssf || orgStatutory.cit || orgStatutory.tds) && (
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Shield className="h-4 w-4 text-slate-600" />
                  {isNp ? 'वैधानिक कटौती' : 'Statutory deductions'}
                </h3>

                {/* SSF */}
                {orgStatutory.ssf && (
                  <SectionBlock
                    title={isNp ? 'सामाजिक सुरक्षा कोष (SSF)' : 'Social Security Fund (SSF)'}
                    enabled={form.ssfEnabled}
                    onToggle={(v) => setField('ssfEnabled', v)}
                    isNp={isNp}
                  >
                    <RateRow
                      label={isNp ? 'कर्मचारी दर' : 'Employee rate'}
                      value={form.employeeSsfRate}
                      onChange={(v) => setField('employeeSsfRate', v)}
                      preview={`Rs. ${fmt(liveCalculation.employeeSsf)}`}
                      previewClass="text-slate-400"
                    />
                    <RateRow
                      label={isNp ? 'नियोक्ता दर' : 'Employer rate'}
                      value={form.employerSsfRate}
                      onChange={(v) => setField('employerSsfRate', v)}
                      preview={`Rs. ${fmt(liveCalculation.employerSsf)}`}
                      previewClass="text-blue-500"
                    />
                  </SectionBlock>
                )}

                {/* CIT */}
                {orgStatutory.cit && (
                  <SectionBlock
                    title={isNp ? 'नागरिक लगानी कोष (CIT)' : 'Citizen Investment Trust (CIT)'}
                    enabled={form.citEnabled}
                    onToggle={(v) => setField('citEnabled', v)}
                    isNp={isNp}
                  >
                    <div>
                      <label className="mb-1 block text-xs text-slate-500">
                        {isNp ? 'मासिक रकम' : 'Monthly amount'}
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          value={form.citAmount}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            setField('citAmount', e.target.value === '' ? 0 : Number(e.target.value))
                          }
                          min="0"
                          step="0.01"
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-8 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                          Rs.
                        </span>
                      </div>
                    </div>
                  </SectionBlock>
                )}

                {/* TDS */}
                {orgStatutory.tds && (
                  <SectionBlock
                    title={isNp ? 'कर कटौती (TDS)' : 'Tax deduction (TDS)'}
                    enabled={form.tdsEnabled}
                    onToggle={(v) => setField('tdsEnabled', v)}
                    isNp={isNp}
                  >
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={form.isMarried}
                        onChange={(e) => setField('isMarried', e.target.checked)}
                        className="h-4 w-4 rounded text-slate-900 focus:ring-slate-200"
                      />
                      <Heart className="h-4 w-4 text-rose-500" />
                      <span className="text-xs text-slate-700">
                        {isNp
                          ? 'विवाहित (पहिलो स्ल्याब रु. ६,००,०००)'
                          : 'Married (first slab Rs. 6,00,000)'}
                      </span>
                    </label>
                  </SectionBlock>
                )}
              </div>
            )}

            {/* ── Advance / loan ── */}
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Briefcase className="h-4 w-4 text-slate-600" />
                {isNp ? 'पेशगी / ऋण कटौती' : 'Advance / loan deduction'}
              </h3>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  {isNp ? 'मासिक कटौती' : 'Monthly deduction'}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    value={form.advanceDeduction}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) =>
                      setField(
                        'advanceDeduction',
                        e.target.value === '' ? 0 : Number(e.target.value),
                      )
                    }
                    min="0"
                    step="0.01"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-8 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                    Rs.
                  </span>
                </div>
              </div>
            </div>

            {/* ── Bank details ── */}
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Building className="h-4 w-4 text-slate-600" />
                {isNp ? 'बैंक विवरण' : 'Bank details'}
              </h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {(
                  [
                    ['bankName', isNp ? 'बैंकको नाम' : 'Bank name'],
                    ['bankAccountName', isNp ? 'खाताधारकको नाम' : 'Account name'],
                    ['bankAccountNumber', isNp ? 'खाता नम्बर' : 'Account number'],
                  ] as [keyof PaySettings, string][]
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className="mb-1 block text-xs font-medium text-slate-500">{label}</label>
                    <input
                      type="text"
                      value={(form as any)[key]}
                      onChange={(e) => setField(key, e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* ── Save / Cancel ── */}
            <div className="flex items-center gap-3">
              <button
                onClick={onSave}
                disabled={saving || !hasUnsavedChanges}
                className="flex-1 rounded-lg ax-primary py-2.5 text-sm font-medium text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving
                  ? isNp
                    ? 'सुरक्षित गर्दै...'
                    : 'Saving...'
                  : isNp
                    ? 'सुरक्षित गर्नुहोस्'
                    : 'Save settings'}
              </button>
              {hasUnsavedChanges && (
                <button
                  onClick={onCancel}
                  className="rounded-lg bg-slate-100 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-200"
                >
                  {isNp ? 'रद्द गर्नुहोस्' : 'Cancel'}
                </button>
              )}
            </div>
            <div className="text-center">
              <span className="text-xs text-slate-400">
                💡 {isNp ? 'Ctrl+S थिच्नुहोस् सुरक्षित गर्न' : 'Press Ctrl+S to save quickly'}
              </span>
            </div>
          </>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-xl bg-slate-100">
              <Users className="h-8 w-8 text-slate-400" />
            </div>
            <h3 className="mb-1 text-sm font-semibold text-slate-900">
              {isNp ? 'कर्मचारी छान्नुहोस्' : 'Select an employee'}
            </h3>
            <p className="text-xs text-slate-500">
              {isNp ? 'बायाँबाट कर्मचारी छान्नुहोस्' : 'Choose an employee from the left'}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

/* ── Small reusable sub-components ── */

function SectionBlock({
  title,
  enabled,
  onToggle,
  isNp,
  children,
}: {
  title: string
  enabled: boolean
  onToggle: (v: boolean) => void
  isNp: boolean
  children?: React.ReactNode
}) {
  return (
    <div className="mb-4 rounded-lg bg-slate-50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm font-medium text-slate-900">{title}</span>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => onToggle(e.target.checked)}
            className="h-4 w-4 rounded text-slate-900 focus:ring-slate-200"
          />
          <span className="text-xs text-slate-500">
            {enabled ? (isNp ? 'सक्रिय' : 'Enabled') : isNp ? 'निष्क्रिय' : 'Disabled'}
          </span>
        </label>
      </div>
      {enabled && <div className="grid grid-cols-2 gap-3">{children}</div>}
    </div>
  )
}

function RateRow({
  label,
  value,
  onChange,
  preview,
  previewClass,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  preview: string
  previewClass: string
}) {
  return (
    <div>
      <label className="mb-1 block text-xs text-slate-500">{label}</label>
      <div className="relative">
        <input
          type="number"
          value={value}
          onFocus={(e) => e.target.select()}
          onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
          min="0"
          max="100"
          step="0.1"
          className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-8 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200"
        />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">%</span>
      </div>
      <div className={`mt-0.5 text-[10px] ${previewClass}`}>{preview}</div>
    </div>
  )
}
