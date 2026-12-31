export type PaymentQuote = {
  plan: string
  tier: string
  cycle: 'MONTHLY' | 'ANNUAL'
  employeeCount: number
  pricePerEmployee: string
  annualBillableMonths: string
  quoteId: string
  amount: string
  currency: string
  periodStart: string
  periodEnd: string
}
export const MONTHLY_PACKAGES = ['BASIC', 'STANDARD', 'PRO'] as const
export function money(value: string | number) {
  return (
    'Rs. ' +
    Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  )
}
export function annualMonths(plan: {
  annualFreeMonths?: number | null
  annualDiscountPercent?: number | null
}) {
  return plan.annualFreeMonths != null
    ? 12 - plan.annualFreeMonths
    : 12 * (1 - Number(plan.annualDiscountPercent ?? 0) / 100)
}
export function shortDate(iso: string | null | undefined) {
  return iso
    ? new Date(iso).toLocaleDateString('en-GB', {
        timeZone: 'Asia/Kathmandu',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—'
}
