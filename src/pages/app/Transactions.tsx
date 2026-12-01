import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Filter, Pencil, Plus, ReceiptText, RotateCcw, Search, Tags, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, NavLink, useSearchParams } from 'react-router-dom'
import { TransactionForm } from '../../components/finance/TransactionForm'
import { Button } from '../../components/ui/Button'
import { Badge, Card, EmptyState, LoadingBlock, Modal, PageTitle } from '../../components/ui/kit'
import { Notice } from '../auth/AuthShell'
import { useWorkspaceLists, type Transaction } from '../../lib/finance'
import { CURRENCY_CODES, formatMoney, monthRange } from '../../lib/money'
import { supabase } from '../../lib/supabase'
import { formatDate } from '../../lib/types'
import { useWorkspace } from '../../lib/workspace'

const PAGE = 50
type Mode = 'all' | 'income' | 'expense'

function TypeIcon({ type }: { type: Transaction['type'] }) {
  const map = {
    income: { icon: ArrowUpRight, cls: 'bg-accent-500/10 text-accent-600 dark:text-accent-400' },
    expense: { icon: ArrowDownLeft, cls: 'bg-danger-500/10 text-danger-500' },
    transfer: { icon: ArrowLeftRight, cls: 'bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300' },
  }[type]
  return (
    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${map.cls}`}>
      <map.icon className="h-4 w-4" />
    </span>
  )
}

type Breakdown = { category_id: string | null; currency: string; total: number; tx_count: number }

export default function Transactions({ mode = 'all' }: { mode?: Mode }) {
  const { current, can } = useWorkspace()
  const ws = current!.workspace
  const { accounts, categories, reload: reloadLists } = useWorkspaceLists(ws.id)
  const [params, setParams] = useSearchParams()
  const [rows, setRows] = useState<Transaction[] | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Transaction | null>(null)
  const [showFilters, setShowFilters] = useState(false)
  const [breakdown, setBreakdown] = useState<Breakdown[]>([])
  const [search, setSearch] = useState(params.get('q') ?? '')

  const filters = {
    type: mode === 'all' ? params.get('type') ?? '' : mode,
    account: params.get('account') ?? '',
    category: params.get('category') ?? '',
    currency: params.get('currency') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    q: params.get('q') ?? '',
    deleted: params.get('deleted') === '1',
  }
  const filterKey = params.toString() + mode

  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const load = useCallback(
    async (offset = 0) => {
      let q = supabase.from('transactions').select('*').eq('workspace_id', ws.id)
      q = filters.deleted ? q.not('deleted_at', 'is', null) : q.is('deleted_at', null)
      if (filters.type) q = q.eq('type', filters.type)
      if (filters.account) q = q.or(`account_id.eq.${filters.account},to_account_id.eq.${filters.account}`)
      if (filters.category) q = q.eq('category_id', filters.category)
      if (filters.currency) q = q.eq('currency', filters.currency)
      if (filters.from) q = q.gte('occurred_at', new Date(filters.from).toISOString())
      if (filters.to) q = q.lt('occurred_at', new Date(new Date(filters.to).getTime() + 86400000).toISOString())
      if (filters.q) q = q.ilike('description', `%${filters.q.replace(/[%_\\]/g, '')}%`)
      const { data, error: err } = await q.order('occurred_at', { ascending: false }).order('created_at', { ascending: false }).range(offset, offset + PAGE)
      if (err) {
        setError(err.message)
        setRows([])
        return
      }
      setError(null)
      const list = (data ?? []) as Transaction[]
      setHasMore(list.length > PAGE)
      setRows((prev) => (offset === 0 ? list.slice(0, PAGE) : [...(prev ?? []), ...list.slice(0, PAGE)]))
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ws.id, filterKey],
  )

  const loadBreakdown = useCallback(async () => {
    if (mode === 'all') return
    const { from, to } = monthRange()
    const { data } = await supabase.rpc('category_breakdown', { p_workspace: ws.id, p_type: mode, p_from: from, p_to: to })
    setBreakdown(((data ?? []) as Breakdown[]).map((b) => ({ ...b, total: Number(b.total) })))
  }, [ws.id, mode])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRows(null)
    load(0)
  }, [load])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadBreakdown()
  }, [loadBreakdown])

  const refreshAll = () => {
    load(0)
    loadBreakdown()
    reloadLists()
  }

  const accName = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts])
  const cat = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])

  const doDelete = async () => {
    if (!confirmDelete) return
    const { error: err } = await supabase.rpc('delete_transaction', { p_id: confirmDelete.id })
    setConfirmDelete(null)
    if (err) return setError(err.message)
    refreshAll()
  }

  const restore = async (t: Transaction) => {
    const { error: err } = await supabase.rpc('restore_transaction', { p_id: t.id })
    if (err) return setError(err.message)
    refreshAll()
  }

  const activeFilterCount = ['account', 'category', 'currency', 'from', 'to', 'deleted', ...(mode === 'all' ? ['type'] : [])].filter((k) => params.get(k)).length
  const title = mode === 'income' ? 'Income' : mode === 'expense' ? 'Expenses' : 'Transactions'

  const breakdownByCurrency = useMemo(() => {
    const m = new Map<string, Breakdown[]>()
    breakdown.forEach((b) => m.set(b.currency, [...(m.get(b.currency) ?? []), b]))
    return [...m.entries()]
  }, [breakdown])

  return (
    <div>
      <PageTitle
        title={title}
        text={mode === 'all' ? 'Every income, expense and transfer in this workspace.' : `This month's ${mode} by category, and the full history.`}
        action={
          <div className="flex gap-2">
            {can('categories.manage') && (
              <Link to="/app/categories" className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:border-brand-300">
                <Tags className="h-4 w-4" /> Categories
              </Link>
            )}
            {can('transactions.add') && (
              <Button
                onClick={() => {
                  setEditing(null)
                  setFormOpen(true)
                }}
              >
                <Plus className="h-4 w-4" /> Add
              </Button>
            )}
          </div>
        }
      />

      <div className="mb-4 flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1 sm:w-fit">
        {[
          { to: '/app/transactions', label: 'All' },
          { to: '/app/income', label: 'Income' },
          { to: '/app/expenses', label: 'Expenses' },
        ].map((t) => (
          <NavLink key={t.to} to={t.to} end className={({ isActive }) => `shrink-0 rounded-lg px-4 py-1.5 text-sm font-medium ${isActive ? 'bg-brand-600 text-white' : 'text-muted hover:text-ink'}`}>
            {t.label}
          </NavLink>
        ))}
      </div>

      {mode !== 'all' && breakdownByCurrency.length > 0 && (
        <div className="mb-6 grid gap-4 lg:grid-cols-2">
          {breakdownByCurrency.map(([cur, items]) => {
            const total = items.reduce((s, b) => s + b.total, 0)
            return (
              <Card key={cur} className="p-5">
                <div className="flex items-baseline justify-between">
                  <p className="text-sm text-muted">This month · {cur}</p>
                  <p className={`text-xl font-bold ${mode === 'income' ? 'text-accent-600 dark:text-accent-400' : 'text-ink'}`}>{formatMoney(total, cur)}</p>
                </div>
                <div className="mt-4 space-y-3">
                  {items.slice(0, 6).map((b) => {
                    const c = b.category_id ? cat.get(b.category_id) : null
                    const pct = total > 0 ? Math.round((b.total / total) * 100) : 0
                    return (
                      <div key={`${b.category_id}-${cur}`}>
                        <div className="flex justify-between text-sm">
                          <span className="flex items-center gap-2 text-ink">
                            <span className="h-2.5 w-2.5 rounded-full" style={{ background: c?.color ?? '#94a3b8' }} />
                            {c?.name ?? 'Uncategorised'}
                          </span>
                          <span className="text-muted">
                            {formatMoney(b.total, cur)} · {pct}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
                          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: c?.color ?? '#94a3b8' }} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <form
          className="relative flex-1"
          onSubmit={(e) => {
            e.preventDefault()
            setFilter('q', search.trim())
          }}
        >
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onBlur={() => setFilter('q', search.trim())}
            placeholder="Search by description"
            className="h-11 w-full rounded-xl border border-line bg-surface pl-9 pr-3 text-sm text-ink outline-none focus:border-brand-500"
          />
        </form>
        <Button variant="secondary" onClick={() => setShowFilters((v) => !v)}>
          <Filter className="h-4 w-4" /> Filters {activeFilterCount > 0 && <Badge tone="brand">{activeFilterCount}</Badge>}
        </Button>
      </div>

      {showFilters && (
        <Card className="mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          {mode === 'all' && (
            <FilterSelect label="Type" value={filters.type} onChange={(v) => setFilter('type', v)} options={[['income', 'Income'], ['expense', 'Expense'], ['transfer', 'Transfer']]} />
          )}
          <FilterSelect label="Account" value={filters.account} onChange={(v) => setFilter('account', v)} options={accounts.map((a) => [a.id, a.name])} />
          <FilterSelect
            label="Category"
            value={filters.category}
            onChange={(v) => setFilter('category', v)}
            options={categories.filter((c) => mode === 'all' || c.kind === mode).map((c) => [c.id, `${c.name} (${c.kind})`])}
          />
          <FilterSelect label="Currency" value={filters.currency} onChange={(v) => setFilter('currency', v)} options={CURRENCY_CODES.map((c) => [c, c])} />
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-muted">From</span>
            <input type="date" value={filters.from} onChange={(e) => setFilter('from', e.target.value)} className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-ink" />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-muted">To</span>
            <input type="date" value={filters.to} onChange={(e) => setFilter('to', e.target.value)} className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-ink" />
          </label>
          {can('transactions.delete') && (
            <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink">
              <input type="checkbox" checked={filters.deleted} onChange={(e) => setFilter('deleted', e.target.checked ? '1' : '')} className="h-4 w-4 accent-brand-600" />
              Show deleted
            </label>
          )}
          <button
            type="button"
            onClick={() => {
              setSearch('')
              setParams(new URLSearchParams(), { replace: true })
            }}
            className="flex items-center gap-1 self-end pb-2 text-sm font-medium text-muted hover:text-ink"
          >
            <X className="h-4 w-4" /> Clear all
          </button>
        </Card>
      )}

      {error && (
        <div className="mb-4">
          <Notice kind="error">{error}</Notice>
        </div>
      )}

      {!rows ? (
        <LoadingBlock />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<ReceiptText className="h-5 w-5" />}
          title={filters.deleted ? 'No deleted transactions' : 'No transactions found'}
          text={activeFilterCount || filters.q ? 'Try changing your filters.' : 'Add your first income or expense to start tracking.'}
        />
      ) : (
        <Card className="divide-y divide-line">
          {rows.map((t) => {
            const c = t.category_id ? cat.get(t.category_id) : null
            const title = t.description || (t.type === 'transfer' ? 'Transfer' : c?.name ?? (t.type === 'income' ? 'Income' : 'Expense'))
            return (
              <div key={t.id} className="flex items-center gap-3 p-4">
                <TypeIcon type={t.type} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{title}</p>
                  <p className="truncate text-xs text-muted">
                    {t.type === 'transfer'
                      ? `${accName.get(t.account_id) ?? 'Account'} → ${accName.get(t.to_account_id ?? '') ?? 'Account'}`
                      : `${accName.get(t.account_id) ?? 'Account'}${c ? ` · ${c.name}` : ''}`}
                    {' · '}
                    {formatDate(t.occurred_at)}
                  </p>
                </div>
                <div className="text-right">
                  <p className={`text-sm font-semibold ${t.type === 'income' ? 'text-accent-600 dark:text-accent-400' : t.type === 'expense' ? 'text-ink' : 'text-brand-600 dark:text-brand-300'}`}>
                    {t.type === 'income' ? '+' : t.type === 'expense' ? '-' : ''}
                    {formatMoney(t.amount, t.currency)}
                  </p>
                  {t.type === 'transfer' && t.to_currency && t.to_currency !== t.currency && <p className="text-xs text-muted">→ {formatMoney(t.to_amount, t.to_currency)}</p>}
                </div>
                <div className="flex shrink-0 gap-0.5">
                  {filters.deleted ? (
                    <button type="button" onClick={() => restore(t)} aria-label="Restore" className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink">
                      <RotateCcw className="h-4 w-4" />
                    </button>
                  ) : (
                    <>
                      {can('transactions.edit') && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(t)
                            setFormOpen(true)
                          }}
                          aria-label="Edit"
                          className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      {can('transactions.delete') && (
                        <button type="button" onClick={() => setConfirmDelete(t)} aria-label="Delete" className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-danger-500/10 hover:text-danger-500">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </Card>
      )}

      {hasMore && (
        <div className="mt-4 text-center">
          <Button variant="secondary" onClick={() => load(rows?.length ?? 0)}>
            Load more
          </Button>
        </div>
      )}

      <TransactionForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={refreshAll}
        workspaceId={ws.id}
        accounts={accounts}
        categories={categories}
        editing={editing}
        defaultType={mode === 'income' ? 'income' : 'expense'}
      />

      <Modal open={confirmDelete !== null} onClose={() => setConfirmDelete(null)} title="Delete transaction?">
        <p className="text-sm text-muted">
          {confirmDelete && `${formatMoney(confirmDelete.amount, confirmDelete.currency)} will be removed and balances will update. You can restore it later from "Show deleted".`}
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmDelete(null)}>
            Cancel
          </Button>
          <Button onClick={doDelete} className="!bg-danger-500 hover:!bg-danger-500/90">
            Delete
          </Button>
        </div>
      </Modal>
    </div>
  )
}

function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[][] }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-ink">
        <option value="">All</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  )
}
