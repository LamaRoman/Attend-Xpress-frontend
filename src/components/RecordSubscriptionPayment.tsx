'use client'
import { useState, useEffect } from 'react'
import { api } from '@/lib/api'

type Quote = {
  plan: string
  cycle: string
  employeeCount: number
  pricePerEmployee: string
  amount: string
  currency: string
  periodStart: string
  periodEnd: string
  annualBillableMonths: string
  quoteId: string
  previousPaidUntil?: string | null
  scheduled?: boolean
}
export default function RecordSubscriptionPayment({
  orgId,
  orgName,
  purpose = 'RENEW',
  onClose,
  onRecorded,
}: {
  orgId: string
  orgName: string
  purpose?: 'RENEW' | 'CONVERT_TRIAL'
  onClose: () => void
  onRecorded: (message: string) => void
}) {
  const [quote, setQuote] = useState<Quote | null>(null)
  const [confirmedReplacement,setConfirmedReplacement]=useState(false)
  const [reference, setReference] = useState('')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  async function refreshQuote() {
    setLoading(true)
    setError('')
    setConfirmedReplacement(false)
    const res = await api.get('/api/v1/super-admin/organizations/' + orgId + '/payment-quote?purpose='+purpose)
    if (res.error) {
      setQuote(null)
      setError(res.error.message)
    } else {
      const q = res.data as Quote
      setQuote(q)
      setAmount(q.amount)
    }
    setLoading(false)
  }
  useEffect(() => {
    void refreshQuote()
  }, [orgId,purpose])
  const exact = !!quote && Number(amount) > 0 && Number(amount) === Number(quote.amount)
  const fmt = (x: string) =>
    new Date(x).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kathmandu',
    })
  async function record() {
    if (!exact || !reference.trim() || saving || (purpose==='CONVERT_TRIAL'&&!confirmedReplacement)) return
    setSaving(true)
    setError('')
    try {
      const res = await api.patch('/api/v1/super-admin/organizations/' + orgId + '/mark-paid', {
        amount: Number(amount),
        reference: reference.trim(),
        quoteId: quote?.quoteId,
        purpose,
        ...(purpose==='CONVERT_TRIAL'?{confirmReplacement:confirmedReplacement}:{})
      })
      if (res.error) {
        setError(res.error.message)
        return
      }
      const result = (
        res.data as { subscription?: { alreadyRecorded?: boolean; nextBillingDate?: string } }
      )?.subscription
      onRecorded(
        result?.alreadyRecorded
          ? 'Payment already recorded; renewal unchanged.'
          : 'Payment recorded. Coverage ends ' +
              (result?.nextBillingDate ? fmt(result.nextBillingDate) : 'the new renewal date') +
              '.',
      )
      onClose()
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Record subscription payment"
        className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
      >
        <h2 className="text-lg font-semibold text-slate-900">{purpose==='CONVERT_TRIAL'?'Convert trial to paid plan':'Record subscription payment'}</h2>
        <p className="mt-1 text-sm text-slate-500">{orgName} · manual bank receipt only</p>
        {loading ? (
          <p className="my-6 text-sm">Calculating current subscription quote…</p>
        ) : (
          quote && (
            <>
              <div className="my-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
                <p className="font-medium">
                  {quote.plan} · {quote.cycle === 'ANNUAL' ? 'Annual' : 'Monthly'}
                </p>
                <p className="mt-1 text-slate-600">
                  {quote.employeeCount} active employees × Rs. {quote.pricePerEmployee}/month
                  {quote.cycle === 'ANNUAL'
                    ? ' × ' + quote.annualBillableMonths + ' billable months'
                    : ''}
                </p>
                <p className="mt-2 text-lg font-semibold">
                  Rs. {quote.amount}{' '}
                  <span className="text-xs font-normal text-slate-500">before applicable tax</span>
                </p>
                <p className="mt-2 text-xs text-slate-600">
                  Coverage: {fmt(quote.periodStart)} – {fmt(quote.periodEnd)}
                </p>
                {quote.scheduled&&<p className="mt-2 text-xs font-medium text-teal-700">Future package payment. The current paid plan continues until the new coverage begins.</p>}
              </div>
              <label className="block text-sm font-medium">
                Received subscription amount (NPR, before tax)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
              <label className="mt-3 block text-sm font-medium">
                Bank transaction / receipt reference
                <input
                  value={reference}
                  maxLength={100}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="Verified transaction reference"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
              {purpose==='CONVERT_TRIAL' && <label className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <input type="checkbox" checked={confirmedReplacement} onChange={e=>setConfirmedReplacement(e.target.checked)} className="mt-1" />
                <span>Start the new paid plan today. The old paid period {quote.previousPaidUntil ? '(previously due '+fmt(quote.previousPaidUntil)+')' : ''} and trial will end; prior receipts are kept. No automatic refund, credit or proration.</span>
              </label>}
              {!exact && (
                <p className="mt-2 text-xs text-amber-700">
                  Amount must match the quote. Review employee count or customer pricing first;
                  partial payments are not posted here.
                </p>
              )}
            </>
          )
        )}
        {error && (
          <p role="alert" className="mt-3 rounded bg-red-50 p-2 text-sm text-red-700">
            {error}{' '}
            <button type="button" onClick={refreshQuote} className="underline">
              Refresh quote
            </button>
          </p>
        )}
        <p className="mt-3 text-xs text-slate-500">
          Confirm only after verifying the actual receipt in your bank account. This does not
          transfer or collect money.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button disabled={saving} onClick={onClose} className="rounded border px-4 py-2 text-xs">
            Cancel
          </button>
          <button
            disabled={saving || !exact || !reference.trim() || (purpose==='CONVERT_TRIAL'&&!confirmedReplacement)}
            onClick={record}
            className="ax-primary rounded px-4 py-2 text-xs text-white disabled:opacity-40"
          >
            {saving ? 'Recording…' : 'Record verified payment'}
          </button>
        </div>
      </section>
    </div>
  )
}
