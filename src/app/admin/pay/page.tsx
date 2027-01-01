'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import AdminLayout from '@/components/AdminLayout'
import RoleGuard from '@/components/RoleGuard'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/auth-context'
import { money, shortDate, type PaymentQuote } from '@/lib/billing-display'
import { subscriptionStatus, type SubLike } from '@/lib/subscription-status'
import { AlertCircle, ArrowLeft, Phone, RefreshCw } from 'lucide-react'

function Renewal() {
  const { user } = useAuth()
  const [quote, setQuote] = useState<PaymentQuote | null>(null)
  const [sub, setSub] = useState<SubLike | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  async function load() {
    setLoading(true)
    setError('')
    setQuote(null)
    setSub(null)
    const [q, s] = await Promise.all([
      api.get('/api/v1/org-settings/payment-quote'),
      api.get('/api/v1/org-settings/subscription'),
    ])
    if (s.data) setSub(s.data as SubLike)
    if (q.data) setQuote(q.data as PaymentQuote)
    else setError(q.error?.message ?? 'A renewal quote is not available.')
    setLoading(false)
  }
  useEffect(() => {
    if (user?.role === 'ORG_ADMIN') void load()
  }, [user?.id, user?.role])
  const status = subscriptionStatus(sub)
  return (
    <AdminLayout>
      <div className="mx-auto max-w-3xl space-y-5">
        <Link
          href="/admin/billing"
          className="inline-flex items-center gap-2 text-sm font-medium text-teal-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Plans & billing
        </Link>
        <header className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Renew subscription</h1>
            <p className="mt-1 text-sm text-slate-500">
              Review your current plan and renewal amount.
            </p>
          </div>
          <button
            onClick={load}
            disabled={loading}
            className="rounded-lg border bg-white p-2.5 text-teal-700"
            aria-label="Refresh quote"
          >
            <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </header>
        {loading ? (
          <p role="status" className="rounded-xl border bg-white p-6">
            Loading current quote…
          </p>
        ) : sub?.scheduledPaidAt ? (
          <section role="status" className="rounded-xl border border-teal-200 bg-teal-50 p-5 text-sm text-teal-900"><h2 className="font-semibold">Next term already paid</h2><p className="mt-2">Your {sub.scheduledPlan?.displayName} subscription is confirmed to start {shortDate(sub.scheduledStart)} and ends {shortDate(sub.scheduledEnd)}. No further payment is due for this term.</p><Link href="/admin/billing" className="mt-3 inline-block font-semibold underline">View billing history</Link></section>
        ) : error ? (
          <div
            role="alert"
            className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900"
          >
            <AlertCircle className="h-5 w-5 shrink-0" />
            {error}
          </div>
        ) : (
          quote && (
            <>
              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="bg-[#0f5f59] p-6 text-white">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-medium">
                      {quote.plan} · {quote.cycle === 'ANNUAL' ? 'Annual' : 'Monthly'}
                    </h2>
                    <span className="rounded-full bg-white/15 px-3 py-1 text-xs">
                      {status.label}
                    </span>
                  </div>
                  <p className="mt-5 text-sm text-teal-100">Subscription renewal</p>
                  <p className="mt-1 text-4xl font-bold">{money(quote.amount)}</p>
                  <p className="mt-2 text-xs text-teal-100">
                    Before applicable tax · no automatic charge
                  </p>
                </div>
                <dl className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-slate-500">Active billable employees</dt>
                    <dd className="mt-1 font-semibold">{quote.employeeCount}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Rate per employee / month</dt>
                    <dd className="mt-1 font-semibold">{money(quote.pricePerEmployee)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Renewal coverage</dt>
                    <dd className="mt-1 font-semibold">
                      {shortDate(quote.periodStart)} – {shortDate(quote.periodEnd)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Billable months</dt>
                    <dd className="mt-1 font-semibold">
                      {quote.cycle === 'ANNUAL' ? Number(quote.annualBillableMonths) : 1}
                    </dd>
                  </div>
                </dl>
                {Number(quote.amount) === 0 && (
                  <p className="border-t bg-slate-50 px-6 py-4 text-sm text-slate-600">
                    There is no subscription amount to record yet. Add an active employee or contact
                    support if you need help.
                  </p>
                )}
              </section>
            </>
          )
        )}
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold">How to renew</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-600">
            <li>Contact Zentara Labs for verified payment instructions.</li>
            <li>Send the actual bank receipt or transaction reference to our team.</li>
            <li>Your subscription is renewed after we verify and record the payment.</li>
          </ol>
          <a
            href="https://www.zentaralabs.com"
            target="_blank"
            rel="noreferrer"
            className="ax-primary mt-4 inline-flex items-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold"
          >
            <Phone className="h-4 w-4" />
            Contact Zentara Labs
          </a>
          <p className="mt-2 text-xs text-slate-500">
            Support: +977 9761154213. Never pay to an unverified account.
          </p>
        </section>
      </div>
    </AdminLayout>
  )
}
export default function PayPage() {
  return (
    <RoleGuard allowedRoles={['ORG_ADMIN']}>
      <Renewal />
    </RoleGuard>
  )
}
