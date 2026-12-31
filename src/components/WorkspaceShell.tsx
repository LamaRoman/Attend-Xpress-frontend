'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { Menu, X, LogOut } from 'lucide-react'
import { useAuth } from '@/contexts/auth-context'
import BrandWordmark from './BrandWordmark'
import NotificationBell from './NotificationBell'
import PoweredBy from './PoweredBy'

export type WorkspaceNavItem = {
  path: string
  label: string
  icon: import('lucide-react').LucideIcon
  exact?: boolean
}
export type WorkspaceNavGroup = { label: string; items: WorkspaceNavItem[] }

/** A single responsive workspace navigation, independent of permissions.
 * The calling layout supplies the already role/plan-filtered links.
 * Protected routes and server authorization are unchanged.
 */
export default function WorkspaceShell({
  groups,
  roleLabel,
  children,
  notifications = false,
}: {
  groups: WorkspaceNavGroup[]
  roleLabel: string
  children: ReactNode
  notifications?: boolean
}) {
  const { user, logout } = useAuth()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const active = (item: WorkspaceNavItem) =>
    item.exact
      ? pathname === item.path
      : pathname === item.path || pathname.startsWith(item.path + '/')
  useEffect(() => {
    setOpen(false)
  }, [pathname])
  useEffect(() => {
    if (!open) return
    function close(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [open])
  if (!user) return null
  const navigation = (mobile = false) => (
    <nav
      aria-label={roleLabel + ' navigation'}
      className="flex-1 space-y-5 overflow-y-auto px-3 py-5"
    >
      {groups
        .filter((group) => group.items.length > 0)
        .map((group) => (
          <section key={group.label}>
            <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              {group.label}
            </p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const selected =
                  active(item) || (item.path === '/admin/billing' && pathname === '/admin/pay')
                return (
                  <Link
                    key={item.path}
                    href={item.path}
                    aria-current={selected ? 'page' : undefined}
                    onClick={() => {
                      if (mobile) setOpen(false)
                    }}
                    className={`ax-nav-link flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${selected ? 'bg-[#e2f2ee] font-semibold text-[#075e58]' : 'text-slate-700 hover:bg-[#edf7f4] hover:text-[#075e58]'}`}
                  >
                    <item.icon className="h-5 w-5 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                )
              })}
            </div>
          </section>
        ))}
    </nav>
  )
  const identity = (
    <div className="flex items-center gap-3 border-t border-slate-200 px-4 py-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-teal-50 font-semibold text-teal-800">
        {user.firstName?.[0]}
        {user.lastName?.[0]}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-900">
          {user.firstName} {user.lastName}
        </p>
        <p className="truncate text-xs text-slate-600">{roleLabel}</p>
      </div>
      {notifications && <NotificationBell />}
      <button
        aria-label="Sign out"
        title="Sign out"
        onClick={logout}
        className="rounded-lg p-2 text-slate-600 hover:bg-rose-50 hover:text-rose-700"
      >
        <LogOut className="h-5 w-5" />
      </button>
    </div>
  )
  const brand = (
    <div className="min-w-0">
      <BrandWordmark className="text-2xl" />
      <p className="mt-0.5 truncate text-xs font-medium text-teal-700">{roleLabel}</p>
    </div>
  )
  return (
    <div className="min-h-screen bg-[#f4f7fa]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[268px] flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex min-h-[86px] items-center border-b border-slate-100 px-5 py-4">
          {brand}
        </div>
        {navigation()}
        {identity}
        <PoweredBy />
      </aside>
      <header className="fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 lg:hidden">
        <div className="flex min-w-0 items-center gap-3">
          <button
            aria-label={open ? 'Close navigation' : 'Open navigation'}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="rounded-lg p-2 hover:bg-teal-50"
          >
            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
          <BrandWordmark />
        </div>
        <div className="flex items-center gap-1">
          {notifications && <NotificationBell />}
          <button
            aria-label="Sign out"
            title="Sign out"
            onClick={logout}
            className="rounded-lg p-2 text-slate-600 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-5 w-5" />
          </button>
        </div>
      </header>
      {open && (
        <div className="fixed inset-x-0 bottom-0 top-16 z-40 lg:hidden">
          <button
            aria-label="Close navigation overlay"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-slate-900/30"
          />
          <aside className="absolute inset-y-0 left-0 flex w-[min(320px,85vw)] flex-col border-r bg-white shadow-xl">
            {navigation(true)}
            {identity}
            <PoweredBy />
          </aside>
        </div>
      )}
      <main className="min-w-0 pt-16 lg:ml-[268px] lg:pt-0">{children}</main>
    </div>
  )
}
