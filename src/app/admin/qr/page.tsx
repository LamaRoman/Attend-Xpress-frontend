'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/auth-context'
import { api } from '@/lib/api'
import AdminLayout from '@/components/AdminLayout'
import { adToBS, BS_MONTHS_EN, BS_MONTHS_NP, toNepaliDigits } from '@/components/BSDatePicker'
import {
  QrCode,
  Printer,
  RefreshCw,
  Download,
  CheckCircle,
  AlertCircle,
  Trash2,
} from 'lucide-react'

interface QRData {
  qrCode: {
    id: string
    token: string
    scanCount: number
    expiresAt: string | null
    createdAt: string
  }
  scanUrl: string
  qrImage: string
  qrImageLarge?: string
  isStatic?: boolean
  isExisting?: boolean
}

function useCountdown(expiresAt: string | null, onExpire: () => void) {
  const [timeLeft, setTimeLeft] = useState('')
  const onExpireRef = useRef(onExpire)
  onExpireRef.current = onExpire

  useEffect(() => {
    if (!expiresAt) {
      setTimeLeft('')
      return
    }

    const tick = () => {
      const diff = new Date(expiresAt).getTime() - Date.now()
      if (diff <= 0) {
        setTimeLeft('00:00:00')
        onExpireRef.current()
        return
      }
      const totalSeconds = Math.floor(diff / 1000)
      const d = Math.floor(totalSeconds / 86400)
      const h = Math.floor((totalSeconds % 86400) / 3600)
      const m = Math.floor((totalSeconds % 3600) / 60)
      const s = totalSeconds % 60
      if (d > 0) {
        setTimeLeft(`${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`)
      } else {
        setTimeLeft(
          `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`,
        )
      }
    }

    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [expiresAt])

  return timeLeft
}

export default function AdminQRPage() {
  const { user, isLoading, language, features, calendarMode } = useAuth()
  const isBranchAdmin = user?.role === 'BRANCH_ADMIN'
  const router = useRouter()
  const isNp = language === 'NEPALI'

  const [qrData, setQrData] = useState<QRData | null>(null)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    if (!isLoading && (!user || (user.role !== 'ORG_ADMIN' && user.role !== 'BRANCH_ADMIN')))
      router.push('/login')
  }, [user, isLoading, router])

  useEffect(() => {
    if (user?.role === 'ORG_ADMIN' || user?.role === 'BRANCH_ADMIN') loadQR()
  }, [user])

  const loadQR = async () => {
    const res = await api.get('/api/v1/qr/active')
    if (res.data) setQrData(res.data as QRData)
  }

  // Auto-refresh rotating QR when it expires
  const handleExpire = useCallback(async () => {
    if (!qrData || qrData.qrCode.expiresAt === null) return
    setGenerating(true)
    const res = await api.post('/api/v1/qr/generate')
    if (res.data) {
      setQrData(res.data as QRData)
      setSuccess(isNp ? 'QR कोड स्वतः नवीकरण भयो' : 'QR code auto-renewed')
      setTimeout(() => setSuccess(''), 3000)
    }
    setGenerating(false)
  }, [qrData, isNp])

  const isStatic = qrData?.isStatic ?? !qrData?.qrCode?.expiresAt
  // CHANGED: always pass expiresAt regardless of isStatic, so both static and rotating show a timer
  const timeLeft = useCountdown(qrData?.qrCode?.expiresAt ?? null, handleExpire)

  // CHANGED: handle both HH:MM:SS and Xd XXh XXm formats for colour
  const countdownColor = () => {
    if (!timeLeft) return ''
    const dMatch = timeLeft.match(/^(\d+)d/)
    const hMatch = timeLeft.match(/(\d+)h/)
    const totalHours = dMatch
      ? parseInt(dMatch[1]) * 24 + (hMatch ? parseInt(hMatch[1]) : 0)
      : parseInt(timeLeft.split(':')[0])
    if (totalHours < 1) return 'text-rose-600'
    if (totalHours < 3) return 'text-amber-600'
    return 'text-emerald-600'
  }

  const generateStaticQR = async () => {
    setGenerating(true)
    setError('')
    const res = await api.post('/api/v1/qr/generate-static')
    if (res.error) {
      setError(res.error.message)
    } else {
      setQrData(res.data as QRData)
      setSuccess(isNp ? 'स्थिर QR कोड सिर्जना गरियो' : 'Static QR code generated')
      setTimeout(() => setSuccess(''), 3000)
    }
    setGenerating(false)
  }

  const regenerateStaticQR = async () => {
    if (
      !confirm(
        isNp
          ? 'पुरानो QR कोड रद्द हुनेछ। नयाँ बनाउने?'
          : 'Old QR will be revoked. Generate new one?',
      )
    )
      return
    setGenerating(true)
    setError('')
    const res = await api.post('/api/v1/qr/regenerate-static')
    if (res.error) {
      setError(res.error.message)
    } else {
      setQrData(res.data as QRData)
      setSuccess(isNp ? 'नयाँ QR कोड सिर्जना गरियो' : 'New QR code generated')
      setTimeout(() => setSuccess(''), 3000)
    }
    setGenerating(false)
  }

  const generateRotatingQR = async () => {
    setGenerating(true)
    setError('')
    const res = await api.post('/api/v1/qr/generate')
    if (res.error) {
      setError(res.error.message)
    } else {
      setQrData(res.data as QRData)
      setSuccess(isNp ? 'QR कोड सिर्जना गरियो (२४ घण्टा)' : 'QR code generated (24 hours)')
      setTimeout(() => setSuccess(''), 3000)
    }
    setGenerating(false)
  }

  const revokeQR = async () => {
    if (!confirm(isNp ? 'सबै सक्रिय QR कोड रद्द गर्ने?' : 'Revoke all active QR codes?')) return
    const res = await api.post('/api/v1/qr/revoke')
    if (res.error) {
      setError(res.error.message)
    } else {
      setQrData(null)
      setSuccess(isNp ? 'QR कोड रद्द गरियो' : 'QR codes revoked')
      setTimeout(() => setSuccess(''), 3000)
    }
  }

  const printQR = () => {
    if (!qrData?.qrImage) return
    const w = window.open('', '_blank')
    if (!w) return

    const orgName = user?.organization?.name || 'Attend Xpress'
    const qrSrc = qrData.qrImageLarge || qrData.qrImage

    const QR_SRC_ALLOWED = /^data:image\/(png|jpeg|svg\+xml);base64,[A-Za-z0-9+/=]+$/
    if (!QR_SRC_ALLOWED.test(qrSrc)) {
      w.close()
      setError(isNp ? 'QR कोड छवि मान्य छैन' : 'QR image is not in the expected format')
      return
    }

    const doc = w.document
    doc.open()
    doc.write('<!DOCTYPE html><html><head><title>QR Code</title></head><body></body></html>')
    doc.close()

    const style = doc.createElement('style')
    style.textContent =
      'body{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;font-family:system-ui,sans-serif;margin:0;background:white}' +
      'h1{margin-bottom:6px;font-size:26px;font-weight:500;color:#0f172a}' +
      'h2{color:#475569;margin-bottom:28px;font-size:17px;font-weight:normal}' +
      'img{max-width:420px;border-radius:14px}' +
      'p{color:#64748b;margin-top:28px;font-size:14px}'
    doc.head.appendChild(style)

    const h1 = doc.createElement('h1')
    h1.textContent = orgName
    doc.body.appendChild(h1)

    const h2 = doc.createElement('h2')
    h2.textContent = isNp ? 'उपस्थिति जनाउन स्क्यान गर्नुहोस्' : 'Scan to record attendance'
    doc.body.appendChild(h2)

    const img = doc.createElement('img')
    img.src = qrSrc
    img.alt = 'QR Code'
    doc.body.appendChild(img)

    const p = doc.createElement('p')
    p.textContent = isNp ? 'Attend Xpress' : 'Attend Xpress'
    doc.body.appendChild(p)

    w.print()
  }

  const downloadQR = () => {
    if (!qrData?.qrImage) return
    const link = document.createElement('a')
    link.download = 'attendance-qr.png'
    link.href = qrData.qrImageLarge || qrData.qrImage
    link.click()
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <div className="h-12 w-12 animate-spin rounded-full border-2 border-slate-100 border-t-slate-800" />
      </div>
    )
  }

  if (!user) return null

  const createdDate = qrData ? (() => {
    const date = new Date(qrData.qrCode.createdAt)
    if (calendarMode !== 'NEPALI') return date.toLocaleDateString(isNp ? 'ne-NP' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    const bs = adToBS(date)
    const label = `${bs.day} ${(isNp ? BS_MONTHS_NP : BS_MONTHS_EN)[bs.month - 1]} ${bs.year}`
    return isNp ? `${toNepaliDigits(bs.day)} ${BS_MONTHS_NP[bs.month - 1]} ${toNepaliDigits(bs.year)}` : label
  })() : '—'
  const hasImage = Boolean(qrData?.qrImage)
  const actionClass = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-[#e3f2ee] hover:border-teal-300 disabled:opacity-50'

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">{isNp ? 'QR कोड व्यवस्थापन' : 'QR code management'}</h1>
          <p className="mt-1 text-sm text-slate-600">{isNp ? 'कर्मचारीहरूको उपस्थितिका लागि QR कोड व्यवस्थापन गर्नुहोस्' : 'Manage the attendance QR used by your employees.'}</p>
        </div>

        {error && (
          <div role="alert" className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />{error}
          </div>
        )}
        {success && (
          <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            <CheckCircle className="h-4 w-4 shrink-0" />{success}
          </div>
        )}

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#d8ebe5] px-4 py-3 sm:px-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#244a44]"><QrCode className="h-5 w-5" />{isNp ? 'उपस्थिति QR' : 'Attendance QR'}</h2>
            {hasImage && <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-sm font-semibold text-teal-800"><span className="h-2 w-2 rounded-full bg-teal-600" />{isStatic ? (isNp ? 'स्थिर QR' : 'Static QR') : (isNp ? 'अस्थायी QR (२४ घण्टा)' : 'Rotating QR (24h)')}</span>}
          </header>
          <div className="grid min-w-0 md:grid-cols-[minmax(240px,0.85fr)_minmax(0,1.15fr)]">
            <div className="flex min-w-0 flex-col items-center justify-center gap-3 border-b border-slate-200 bg-[#f4f9f7] px-4 py-5 text-center md:border-b-0 md:border-r">
              {hasImage && qrData ? (
                <>
                  <div className="rounded-xl border border-teal-200 bg-white p-3">
                    <img src={qrData.qrImage} alt="QR Code" className="h-auto w-52 max-w-full sm:w-60" />
                  </div>
                  <p className="text-base font-semibold text-slate-900 break-words max-w-full">{user.organization?.name || 'Attend Xpress'}</p>
                  <p className="text-sm text-slate-600">{isNp ? 'उपस्थिति जनाउन स्क्यान गर्नुहोस्' : 'Scan to clock in or clock out'}</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button onClick={printQR} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"><Printer className="h-4 w-4" />{isNp ? 'प्रिन्ट' : 'Print'}</button>
                    <button onClick={downloadQR} className={actionClass}><Download className="h-4 w-4" />{isNp ? 'डाउनलोड' : 'Download'}</button>
                  </div>
                </>
              ) : (
                <>
                  <div className="rounded-xl bg-white p-5 text-teal-700"><QrCode className="h-16 w-16" /></div>
                  <h3 className="text-lg font-semibold text-slate-900">{isNp ? 'कुनै सक्रिय QR कोड छैन' : 'No active QR code'}</h3>
                  <p className="max-w-xs text-sm text-slate-600">{isBranchAdmin ? (isNp ? 'प्रशासकले QR कोड सिर्जना गर्नुपर्छ।' : 'Ask your organization admin to generate an attendance QR.') : (isNp ? 'उपस्थिति सुरु गर्न QR कोड बनाउनुहोस्।' : 'Generate a QR code to start recording attendance.')}</p>
                </>
              )}
            </div>
            <div className="min-w-0 p-4 sm:p-5">
              {hasImage && qrData && (
                <>
                  <h3 className="text-base font-semibold text-slate-900">{isNp ? 'QR विवरण' : 'QR details'}</h3>
                  <dl className="mt-2 divide-y divide-slate-100 text-sm">
                    <div className="flex items-center justify-between gap-3 py-2.5"><dt className="text-slate-600">{isNp ? 'स्क्यान' : 'Total scans'}</dt><dd className="font-semibold tabular-nums text-slate-900">{qrData.qrCode.scanCount}</dd></div>
                    <div className="flex items-center justify-between gap-3 py-2.5"><dt className="text-slate-600">{isNp ? 'सिर्जना' : 'Created'}</dt><dd className="font-semibold text-slate-900 text-right">{createdDate}</dd></div>
                    <div className="flex items-center justify-between gap-3 py-2.5"><dt className="text-slate-600">{isNp ? 'समाप्ति' : 'Expires'}</dt><dd className={`font-semibold tabular-nums text-right ${countdownColor() || 'text-slate-900'}`}>{timeLeft || (isNp ? 'कहिल्यै' : 'Never')}</dd></div>
                  </dl>
                </>
              )}
              {!isBranchAdmin && (
                <div className={hasImage ? 'mt-4 border-t border-slate-200 pt-4' : ''}>
                  <h3 className="text-base font-semibold text-slate-900">{isNp ? 'QR व्यवस्थापन' : 'Manage QR'}</h3>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {features.staticQR && <button onClick={qrData && isStatic ? regenerateStaticQR : generateStaticQR} disabled={generating} className={qrData ? actionClass : 'inline-flex min-h-10 items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50'}><QrCode className="h-4 w-4" />{qrData && isStatic ? (isNp ? 'नयाँ स्थिर QR' : 'Regenerate static') : (isNp ? 'स्थिर QR' : 'Generate static QR')}</button>}
                    {features.rotatingQR && <button onClick={generateRotatingQR} disabled={generating} className={actionClass}><RefreshCw className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />{isNp ? 'अस्थायी QR' : 'Rotating QR'}</button>}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{isNp ? 'स्थिर QR प्रिन्ट गरेर राख्न सकिन्छ।' : features.rotatingQR ? 'Static QR can be printed and displayed. Rotating QR is valid for 24 hours.' : 'Print and display the static QR at your workplace.'}</p>
                  {qrData && <button onClick={revokeQR} className="mt-3 inline-flex items-center gap-2 rounded-lg py-2 text-sm font-semibold text-rose-700 hover:text-rose-900"><Trash2 className="h-4 w-4" />{isNp ? 'QR रद्द' : 'Revoke QR'}</button>}
                </div>
              )}
              {isBranchAdmin && <p className="mt-4 text-sm text-slate-600">{isNp ? 'QR कोड संस्थाको प्रशासकले व्यवस्थापन गर्छन्।' : 'The organization admin manages this QR code.'}</p>}
            </div>
          </div>
          <div className="border-t border-slate-200 px-4 py-3 sm:px-5">
            <h3 className="mb-2 text-sm font-semibold text-slate-900">{isNp ? 'कसरी प्रयोग गर्ने?' : 'How it works'}</h3>
            <ol className="grid grid-cols-1 gap-2 text-sm text-slate-600 sm:grid-cols-3">
              {[isNp ? 'QR कोड देखाउनुहोस्' : 'Display the QR code', isNp ? 'कर्मचारीले फोनले स्क्यान गर्छन्' : 'Employees scan with their phone', isNp ? 'आईडी हालेर उपस्थिति जनाउनुहोस्' : 'Enter ID to clock in or out'].map((step, index) => <li key={step} className="flex items-center gap-2"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-semibold text-teal-800">{index + 1}</span>{step}</li>)}
            </ol>
          </div>
        </section>
      </div>
    </AdminLayout>
  )
}
