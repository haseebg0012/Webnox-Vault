import { AlertTriangle, ArrowDownLeft, ArrowLeftRight, ArrowRight, ArrowUpRight, Plus, Wallet } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { TransactionForm } from '../../components/finance/TransactionForm'
import { Button } from '../../components/ui/Button'
import { Card, EmptyState, LoadingBlock } from '../../components/ui/kit'
import { DueReminders } from '../../components/app/DueReminders'
import { useWorkspaceLists, type Transaction } from '../../lib/finance'
import { CURRENCY_META, formatMoney, monthRange } from '../../lib/money'
import { supabase } from '../../lib/supabase'
import { formatDate } from '../../lib/types'
import { useWorkspace } from '../../lib/workspace'

type Summary = { currency: string; balance: number; income: number; expense: number; investments: number; saved: number }
type NetWorth = { base: string; total: number; missing: string[] }
type BudgetAlert = { name: string; currency: string; amount: number; spent: number; alert_percent: number }

export default function Dashboard() {
  const { current, profile, can } = useWorkspace()
  const ws = current!.workspace
  const { accounts, categories, reload: reloadLists } = useWorkspaceLists(ws.id)
  const [summary, setSummary] = useState<Summary[] | null>(null)
  const [netWorth, setNetWorth] = useState<NetWorth | null>(null)
  const [recent, setRecent] = useState<Transaction[]>([])
  const [alerts, setAlerts] = useState<BudgetAlert[]>([])
  const [formOpen, setFormOpen] = useState(false)
  const canView = can('transactions.view')

  const load = useCallback(async () => {
    if (!canView) {
      setSummary([])
      return
    }
    const { from, to } = monthRange()
    const [s, n, r, b, p] = await Promise.all([
      supabase.rpc('workspace_currency_summary', { p_workspace: ws.id, p_from: from, p_to: to }),
      supabase.rpc('workspace_net_worth', { p_workspace: ws.id }),
      supabase.from('transactions').select('*').eq('workspace_id', ws.id).is('deleted_at', null).order('occurred_at', { ascending: false }).limit(6),
      supabase.from('budgets').select('id, name, currency, amount, alert_percent').eq('workspace_id', ws.id).eq('is_active', true),
      supabase.rpc('budget_progress', { p_workspace: ws.id }),
    ])
    setSummary(((s.data ?? []) as Summary[]).map((x) => ({ ...x, balance: Number(x.balance), income: Number(x.income), expense: Number(x.expense), investments: Number(x.investments), saved: Number(x.saved) })))
    setNetWorth(n.data ? { ...(n.data as NetWorth), total: Number((n.data as NetWorth).total) } : null)
    setRecent((r.data ?? []) as Transaction[])
    const spent = new Map(((p.data ?? []) as { budget_id: string; spent: number }[]).map((x) => [x.budget_id, Number(x.spent)]))
    setAlerts(
      ((b.data ?? []) as (BudgetAlert & { id: string })[])
        .map((x) => ({ ...x, amount: Number(x.amount), spent: spent.get(x.id) ?? 0 }))
        .filter((x) => (x.spent / x.amount) * 100 >= x.alert_percent),
    )
  }, [ws.id, canView])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  const accName = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts])
  const catName = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories])

  const firstName = profile?.full_name?.split(' ')[0] ?? 'there'
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const month = new Date().toLocaleString(undefined, { month: 'long' })

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted">{greeting},</p>
          <h1 className="text-2xl font-bold text-ink sm:text-3xl">{firstName}</h1>
        </div>
        {can('transactions.add') && (
          <Button onClick={() => setFormOpen(true)}>
            <Plus className="h-4 w-4" /> Add transaction
          </Button>
        )}
      </div>

      <DueReminders />

      {!canView ? (
        <EmptyState icon={<Wallet className="h-5 w-5" />} title="No access to financial data" text="Ask the workspace owner to give your role permission to view transactions." />
      ) : !summary ? (
        <LoadingBlock />
      ) : summary.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-5 w-5" />}
          title="Let's set up your money"
          text="Start by adding the accounts where your money lives. Then record your income and expenses."
          action={
            can('accounts.manage') && (
              <Link to="/app/accounts">
                <Button>Add your first account</Button>
              </Link>
            )
          }
        />
      ) : (
        <>
          {netWorth && (
            <Card className="relative mb-6 overflow-hidden p-6">
              <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-brand-500/10 blur-2xl" />
              <p className="text-sm text-muted">Net worth · {netWorth.base}</p>
              <p className="mt-1 font-display text-3xl font-bold text-ink sm:text-4xl">{formatMoney(netWorth.total, netWorth.base)}</p>
              <p className="mt-1 text-xs text-muted">Accounts plus investments, converted with your saved exchange rates.</p>
              {netWorth.missing.length > 0 && (
                <p className="mt-3 flex items-start gap-1.5 text-xs text-warning-500">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Not included: {netWorth.missing.join(', ')}. Add a rate to {netWorth.base} in{' '}
                    {can('settings.manage') ? (
                      <Link to="/app/settings" className="underline">
                        Settings
                      </Link>
                    ) : (
                      'Settings'
                    )}{' '}
                    to include them.
                  </span>
                </p>
              )}
            </Card>
          )}

          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {summary.map((s) => (
              <Card key={s.currency} className="p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-muted">
                    {CURRENCY_META[s.currency]?.flag} {s.currency}
                  </p>
                  <p className="text-xs text-muted">{month}</p>
                </div>
                <p className={`mt-2 font-display text-2xl font-bold ${s.balance < 0 ? 'text-danger-500' : 'text-ink'}`}>{formatMoney(s.balance, s.currency)}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-accent-500/10 px-2.5 py-2">
                    <p className="text-muted">Income</p>
                    <p className="mt-0.5 font-semibold text-accent-600 dark:text-accent-400">{formatMoney(s.income, s.currency)}</p>
                  </div>
                  <div className="rounded-lg bg-danger-500/10 px-2.5 py-2">
                    <p className="text-muted">Expenses</p>
                    <p className="mt-0.5 font-semibold text-danger-500">{formatMoney(s.expense, s.currency)}</p>
                  </div>
                </div>
                {(s.saved > 0 || s.investments > 0) && (
                  <p className="mt-3 text-xs text-muted">
                    {s.saved > 0 && `Saved ${formatMoney(s.saved, s.currency)}`}
                    {s.saved > 0 && s.investments > 0 && ' · '}
                    {s.investments > 0 && `Invested ${formatMoney(s.investments, s.currency)}`}
                  </p>
                )}
              </Card>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
            <Card className="p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-semibold text-ink">Recent transactions</h2>
                <Link to="/app/transactions" className="flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline dark:text-brand-400">
                  View all <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
              {recent.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">No transactions yet.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {recent.map((t) => {
                    const Icon = t.type === 'income' ? ArrowUpRight : t.type === 'expense' ? ArrowDownLeft : ArrowLeftRight
                    return (
                      <li key={t.id} className="flex items-center gap-3 py-3">
                        <span
                          className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${
                            t.type === 'income' ? 'bg-accent-500/10 text-accent-600' : t.type === 'expense' ? 'bg-danger-500/10 text-danger-500' : 'bg-brand-50 text-brand-600 dark:bg-brand-900/40'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-ink">{t.description || (t.category_id ? catName.get(t.category_id) : null) || (t.type === 'transfer' ? 'Transfer' : t.type)}</p>
                          <p className="truncate text-xs text-muted">
                            {accName.get(t.account_id)} · {formatDate(t.occurred_at)}
                          </p>
                        </div>
                        <p className={`text-sm font-semibold ${t.type === 'income' ? 'text-accent-600 dark:text-accent-400' : 'text-ink'}`}>
                          {t.type === 'income' ? '+' : t.type === 'expense' ? '-' : ''}
                          {formatMoney(t.amount, t.currency)}
                        </p>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Card>

            <Card className="p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-semibold text-ink">Budget alerts</h2>
                <Link to="/app/budgets" className="text-sm font-medium text-brand-600 hover:underline dark:text-brand-400">
                  Budgets
                </Link>
              </div>
              {alerts.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">All budgets are on track.</p>
              ) : (
                <ul className="space-y-3">
                  {alerts.map((a) => {
                    const pct = Math.round((a.spent / a.amount) * 100)
                    return (
                      <li key={a.name + a.currency}>
                        <div className="flex justify-between text-sm">
                          <span className="font-medium text-ink">{a.name}</span>
                          <span className={pct >= 100 ? 'text-danger-500' : 'text-warning-500'}>{pct}%</span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
                          <div className={`h-full rounded-full ${pct >= 100 ? 'bg-danger-500' : 'bg-warning-500'}`} style={{ width: `${Math.min(100, pct)}%` }} />
                        </div>
                        <p className="mt-1 text-xs text-muted">
                          {formatMoney(a.spent, a.currency)} of {formatMoney(a.amount, a.currency)}
                        </p>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}

      <TransactionForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          load()
          reloadLists()
        }}
        workspaceId={ws.id}
        accounts={accounts}
        categories={categories}
      />
    </div>
  )
}
