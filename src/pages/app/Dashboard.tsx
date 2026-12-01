import { ArrowRight, Briefcase, Coins, LineChart, PiggyBank, Sparkles, Users, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Card } from '../../components/ui/kit'
import { supabase } from '../../lib/supabase'
import { ROLE_LABELS, formatDate } from '../../lib/types'
import { useWorkspace } from '../../lib/workspace'

const upcoming = [
  { icon: Wallet, title: 'Accounts and transactions', text: 'Cash, banks, wallets and every income or expense.' },
  { icon: PiggyBank, title: 'Savings and budgets', text: 'Goals, contributions and monthly limits.' },
  { icon: LineChart, title: 'Investments', text: 'Track buys, values and profit or loss.' },
  { icon: Briefcase, title: 'Jobs and shifts', text: 'Hourly pay calculated for you.' },
  { icon: Sparkles, title: 'Vault AI', text: 'Add anything by typing or speaking.' },
]

export default function Dashboard() {
  const { current, profile, permissions } = useWorkspace()
  const [memberCount, setMemberCount] = useState<number | null>(null)
  const ws = current!.workspace

  useEffect(() => {
    let cancelled = false
    supabase
      .from('workspace_members')
      .select('user_id', { count: 'exact', head: true })
      .eq('workspace_id', ws.id)
      .then(({ count }) => {
        if (!cancelled) setMemberCount(count ?? 0)
      })
    return () => {
      cancelled = true
    }
  }, [ws.id])

  const firstName = profile?.full_name?.split(' ')[0] ?? 'there'
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  return (
    <div>
      <div className="mb-8">
        <p className="text-sm text-muted">{greeting},</p>
        <h1 className="text-2xl font-bold text-ink sm:text-3xl">{firstName}</h1>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs font-medium text-muted">Workspace</p>
          <p className="mt-2 truncate text-lg font-semibold text-ink">{ws.name}</p>
          <div className="mt-2">
            <Badge tone="brand">{ws.type === 'personal' ? 'Personal' : 'Team'}</Badge>
          </div>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-muted">Your role</p>
          <p className="mt-2 text-lg font-semibold text-ink">{ROLE_LABELS[current!.role]}</p>
          <p className="mt-2 text-xs text-muted">{permissions.length} permissions</p>
        </Card>
        <Card className="p-5">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
            <Coins className="h-3.5 w-3.5" /> Base currency
          </p>
          <p className="mt-2 text-lg font-semibold text-ink">{ws.base_currency}</p>
          <p className="mt-2 text-xs text-muted">Totals are shown in this currency</p>
        </Card>
        <Card className="p-5">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
            <Users className="h-3.5 w-3.5" /> Members
          </p>
          <p className="mt-2 text-lg font-semibold text-ink">{memberCount ?? '...'}</p>
          <p className="mt-2 text-xs text-muted">Created {formatDate(ws.created_at)}</p>
        </Card>
      </div>

      <Card className="mt-6 p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-ink">Your financial tools are on the way</h2>
            <p className="mt-1 text-sm text-muted">The workspace is ready. These modules will appear here as they are released.</p>
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {upcoming.map((u) => (
            <div key={u.title} className="flex gap-3 rounded-xl border border-line bg-surface-2 p-4">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
                <u.icon className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink">{u.title}</p>
                <p className="mt-0.5 text-xs text-muted">{u.text}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {ws.type === 'personal' && (
        <Card className="mt-6 flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-ink">Managing money with family or a team?</h2>
            <p className="mt-1 text-sm text-muted">Request a team workspace and invite people with their own roles.</p>
          </div>
          <Link to="/create-workspace" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline dark:text-brand-400">
            Request team workspace <ArrowRight className="h-4 w-4" />
          </Link>
        </Card>
      )}
    </div>
  )
}
