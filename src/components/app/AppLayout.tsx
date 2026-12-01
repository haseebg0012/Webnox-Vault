import { AnimatePresence, motion } from 'framer-motion'
import { BellRing, Briefcase, Building2, CreditCard, Check, ChevronsUpDown, Gauge, LayoutDashboard, LineChart, LogOut, MoreHorizontal, PiggyBank, Plus, ReceiptText, Settings, Shield, ShieldOff, User, Users, Wallet, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../lib/auth'
import { needsAttention, useReminders } from '../../lib/reminders'
import { ROLE_LABELS } from '../../lib/types'
import { useWorkspace } from '../../lib/workspace'
import { Logo, LogoMark } from '../brand/Logo'
import { LinkButton } from '../ui/Button'
import { Avatar, Spinner } from '../ui/kit'
import { ThemeToggle } from '../ui/ThemeToggle'

function useClickOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close()
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open, close])
  return ref
}

export function FullScreenMessage({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center bg-surface-2 px-4">
      <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-8 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-300">{icon}</span>
        <h1 className="mt-5 text-xl font-bold text-ink">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
        {action && <div className="mt-6">{action}</div>}
      </div>
    </div>
  )
}

function WorkspaceSwitcher() {
  const { memberships, current, switchTo } = useWorkspace()
  const [open, setOpen] = useState(false)
  const ref = useClickOutside(open, () => setOpen(false))
  const navigate = useNavigate()
  if (!current) return null

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2.5 rounded-xl border border-line bg-surface px-2.5 py-2 text-left transition hover:border-brand-300"
      >
        {current.workspace.logo_url ? (
          <img src={current.workspace.logo_url} alt="" className="h-8 w-8 rounded-lg object-cover" />
        ) : (
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-600 text-sm font-bold text-white">
            {current.workspace.name.charAt(0).toUpperCase()}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-ink">{current.workspace.name}</span>
          <span className="block text-xs text-muted">{ROLE_LABELS[current.role]}</span>
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
            className="absolute left-0 right-0 z-50 mt-2 min-w-[240px] rounded-2xl border border-line bg-surface p-1.5 shadow-xl"
          >
            <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-muted">Workspaces</p>
            <div className="max-h-64 overflow-y-auto">
              {memberships.map((m) => (
                <button
                  key={m.workspace.id}
                  type="button"
                  onClick={() => {
                    switchTo(m.workspace.id)
                    setOpen(false)
                    navigate('/app/dashboard')
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left hover:bg-surface-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{m.workspace.name}</span>
                    <span className="block text-xs text-muted">
                      {m.workspace.type === 'personal' ? 'Personal' : 'Team'} · {ROLE_LABELS[m.role]}
                      {m.workspace.status === 'suspended' && ' · Suspended'}
                    </span>
                  </span>
                  {m.workspace.id === current.workspace.id && <Check className="h-4 w-4 text-brand-600" />}
                </button>
              ))}
            </div>
            <div className="mt-1 border-t border-line pt-1">
              <Link to="/select-workspace" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink hover:bg-surface-2">
                <Building2 className="h-4 w-4 text-muted" /> All workspaces
              </Link>
              <Link to="/create-workspace" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink hover:bg-surface-2">
                <Plus className="h-4 w-4 text-muted" /> Request team workspace
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function UserMenu() {
  const { profile, isMaster } = useWorkspace()
  const { signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const ref = useClickOutside(open, () => setOpen(false))

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-label="Account menu" className="rounded-full ring-brand-500 focus-visible:ring-2">
        <Avatar name={profile?.full_name ?? profile?.email} url={profile?.avatar_url} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 z-50 mt-2 w-60 rounded-2xl border border-line bg-surface p-1.5 shadow-xl"
          >
            <div className="px-3 py-2">
              <p className="truncate text-sm font-semibold text-ink">{profile?.full_name}</p>
              <p className="truncate text-xs text-muted">{profile?.email}</p>
            </div>
            <div className="border-t border-line pt-1">
              <Link to="/app/profile" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink hover:bg-surface-2">
                <User className="h-4 w-4 text-muted" /> My profile
              </Link>
              {isMaster && (
                <Link to="/master" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink hover:bg-surface-2">
                  <Shield className="h-4 w-4 text-muted" /> Master Admin
                </Link>
              )}
              <button type="button" onClick={signOut} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-danger-500 hover:bg-surface-2">
                <LogOut className="h-4 w-4" /> Sign out
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Small count of payments that need attention, shown next to the Reminders link. */
function ReminderBadge() {
  const { current, can } = useWorkspace()
  const { reminders } = useReminders(current!.workspace.id, can('reminders.view'))
  const count = needsAttention(reminders).length
  if (count === 0) return null
  return <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-danger-500 px-1.5 text-[11px] font-bold text-white">{count}</span>
}

export function AppLayout() {
  const { loading, error, current, can, memberships } = useWorkspace()
  const { signOut } = useAuth()
  const { pathname } = useLocation()
  const [moreOpen, setMoreOpen] = useState(false)

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-bg">
        <Spinner className="h-8 w-8" />
      </div>
    )
  }

  if (error) {
    return <FullScreenMessage icon={<ShieldOff className="h-6 w-6" />} title="Could not load your workspaces" text={error} action={<LinkButton to="/">Back to home</LinkButton>} />
  }

  if (!current) {
    return (
      <FullScreenMessage
        icon={<Building2 className="h-6 w-6" />}
        title="No workspace yet"
        text="Your personal workspace is created when you sign up. If you see this, please request a workspace or contact the Webnox Vault team."
        action={<LinkButton to="/create-workspace">Request a workspace</LinkButton>}
      />
    )
  }

  if (current.workspace.status === 'suspended') {
    return (
      <FullScreenMessage
        icon={<ShieldOff className="h-6 w-6" />}
        title="This workspace is suspended"
        text={`"${current.workspace.name}" has been suspended by the Webnox Vault team. Contact the team to reactivate it.`}
        action={
          <div className="flex flex-col gap-2">
            {memberships.length > 1 && <LinkButton to="/select-workspace">Open another workspace</LinkButton>}
            <button type="button" onClick={signOut} className="text-sm font-medium text-muted hover:text-ink">
              Sign out
            </button>
          </div>
        }
      />
    )
  }

  const nav = [
    { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard, show: true },
    { to: '/app/transactions', label: 'Transactions', icon: ReceiptText, show: can('transactions.view'), also: ['/app/income', '/app/expenses', '/app/categories'] },
    { to: '/app/accounts', label: 'Accounts', icon: Wallet, show: can('transactions.view') },
    { to: '/app/savings', label: 'Savings', icon: PiggyBank, show: can('transactions.view') },
    { to: '/app/jobs', label: 'Jobs', icon: Briefcase, show: can('jobs.view') },
    { to: '/app/cards', label: 'Cards', icon: CreditCard, show: can('cards.view') },
    { to: '/app/reminders', label: 'Reminders', icon: BellRing, show: can('reminders.view'), badge: true },
    { to: '/app/investments', label: 'Investments', icon: LineChart, show: can('investments.view') },
    { to: '/app/budgets', label: 'Budgets', icon: Gauge, show: can('reports.view') || can('budgets.manage') },
    { to: '/app/members', label: 'Members', icon: Users, show: can('members.view') },
    { to: '/app/settings', label: 'Settings', icon: Settings, show: can('settings.manage') },
    { to: '/app/profile', label: 'Profile', icon: User, show: true },
  ].filter((n) => n.show)
  const primary = nav.slice(0, 4)
  const more = nav.slice(4)

  return (
    <div className="min-h-screen bg-surface-2">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-line bg-surface lg:flex">
        <div className="flex h-16 items-center px-5">
          <Link to="/app/dashboard">
            <Logo />
          </Link>
        </div>
        <div className="px-4">
          <WorkspaceSwitcher />
        </div>
        <nav className="mt-6 flex-1 space-y-1 overflow-y-auto px-3">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive || item.also?.includes(pathname) ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300' : 'text-muted hover:bg-surface-2 hover:text-ink'
                }`
              }
            >
              <item.icon className="h-[18px] w-[18px]" /> {item.label}
              {item.badge && <ReminderBadge />}
            </NavLink>
          ))}
        </nav>
        <p className="px-5 pb-5 text-xs text-muted">Webnox Vault · Webnox Hub</p>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur-xl">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-3 lg:hidden">
              <Link to="/app/dashboard" className="shrink-0">
                <LogoMark className="h-8 w-8" />
              </Link>
              <div className="min-w-0 max-w-[220px] flex-1">
                <WorkspaceSwitcher />
              </div>
            </div>
            <div className="hidden lg:block" />
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <UserMenu />
            </div>
          </div>
        </header>

        <main key={current.workspace.id} className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:pb-12 lg:pt-8">
          <Outlet />
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <div className="grid" style={{ gridTemplateColumns: `repeat(${primary.length + (more.length ? 1 : 0)}, minmax(0, 1fr))` }}>
          {primary.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${isActive || item.also?.includes(pathname) ? 'text-brand-600 dark:text-brand-400' : 'text-muted'}`
              }
            >
              <item.icon className="h-5 w-5" />
              {item.label}
            </NavLink>
          ))}
          {more.length > 0 && (
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${more.some((m) => m.to === pathname) ? 'text-brand-600 dark:text-brand-400' : 'text-muted'}`}
            >
              <MoreHorizontal className="h-5 w-5" />
              More
            </button>
          )}
        </div>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 lg:hidden" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl border-t border-line bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between px-2">
              <p className="font-semibold text-ink">More</p>
              <button type="button" onClick={() => setMoreOpen(false)} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-lg text-muted">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {more.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMoreOpen(false)}
                  className={({ isActive }) => `flex flex-col items-center gap-2 rounded-2xl border p-4 text-xs font-medium ${isActive ? 'border-brand-300 bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300' : 'border-line text-ink'}`}
                >
                  <item.icon className="h-5 w-5" />
                  <span className="flex items-center gap-1.5">
                    {item.label}
                    {item.badge && <ReminderBadge />}
                  </span>
                </NavLink>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
