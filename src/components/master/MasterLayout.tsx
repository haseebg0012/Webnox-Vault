import { ArrowLeft, Building2, ClipboardList, Gauge, KeyRound, ScrollText, Shield, Users } from 'lucide-react'
import { Link, NavLink, Navigate, Outlet } from 'react-router-dom'
import { useWorkspace } from '../../lib/workspace'
import { Logo } from '../brand/Logo'
import { Spinner } from '../ui/kit'
import { ThemeToggle } from '../ui/ThemeToggle'

const nav = [
  { to: '/master', label: 'Overview', icon: Gauge, end: true },
  { to: '/master/requests', label: 'Requests', icon: ClipboardList },
  { to: '/master/workspaces', label: 'Workspaces', icon: Building2 },
  { to: '/master/users', label: 'Users', icon: Users },
  { to: '/master/permissions', label: 'Permissions', icon: KeyRound },
  { to: '/master/audit-logs', label: 'Audit logs', icon: ScrollText },
]

export function MasterLayout() {
  const { loading, isMaster } = useWorkspace()

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-bg">
        <Spinner className="h-8 w-8" />
      </div>
    )
  }
  if (!isMaster) return <Navigate to="/app" replace />

  return (
    <div className="min-h-screen bg-surface-2">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-line bg-surface lg:flex">
        <div className="flex h-16 items-center px-5">
          <Link to="/master">
            <Logo />
          </Link>
        </div>
        <div className="mx-4 flex items-center gap-2 rounded-xl bg-danger-500/10 px-3 py-2 text-xs font-semibold text-danger-500">
          <Shield className="h-4 w-4" /> Master Admin
        </div>
        <nav className="mt-6 flex-1 space-y-1 px-3">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300' : 'text-muted hover:bg-surface-2 hover:text-ink'
                }`
              }
            >
              <item.icon className="h-[18px] w-[18px]" /> {item.label}
            </NavLink>
          ))}
        </nav>
        <Link to="/app" className="mx-3 mb-5 flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-muted hover:bg-surface-2 hover:text-ink">
          <ArrowLeft className="h-4 w-4" /> Back to my workspace
        </Link>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur-xl">
          <div className="flex h-16 items-center justify-between px-4 sm:px-6">
            <div className="flex items-center gap-2 lg:hidden">
              <Shield className="h-5 w-5 text-danger-500" />
              <span className="font-semibold text-ink">Master Admin</span>
            </div>
            <div className="hidden lg:block" />
            <div className="flex items-center gap-2">
              <Link to="/app" className="text-sm font-medium text-muted hover:text-ink lg:hidden">
                Exit
              </Link>
              <ThemeToggle />
            </div>
          </div>
          <div className="flex gap-1 overflow-x-auto px-3 pb-2 lg:hidden">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${isActive ? 'bg-brand-600 text-white' : 'text-muted'}`
                }
              >
                <item.icon className="h-3.5 w-3.5" /> {item.label}
              </NavLink>
            ))}
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
