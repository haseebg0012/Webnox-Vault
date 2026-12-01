import { AlertTriangle, Gauge, Pencil, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Badge, Card, EmptyState, LoadingBlock, Modal, PageTitle, SelectField } from '../../components/ui/kit'
import { Field, Notice } from '../auth/AuthShell'
import { useWorkspaceLists } from '../../lib/finance'
import { CURRENCY_CODES, formatMoney, parseAmount } from '../../lib/money'
import { supabase } from '../../lib/supabase'
import { useWorkspace } from '../../lib/workspace'

type Budget = { id: string; name: string; category_id: string | null; currency: string; amount: number; alert_percent: number; is_active: boolean; spent: number }

export default function Budgets() {
  const { current, can } = useWorkspace()
  const ws = current!.workspace
  const canManage = can('budgets.manage')
  const { categories } = useWorkspaceLists(ws.id)
  const [budgets, setBudgets] = useState<Budget[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Budget | null>(null)
  const [form, setForm] = useState({ name: '', category_id: '', currency: ws.base_currency, amount: '', alert: '80' })
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [b, p] = await Promise.all([
      supabase.from('budgets').select('*').eq('workspace_id', ws.id).order('created_at'),
      supabase.rpc('budget_progress', { p_workspace: ws.id }),
    ])
    if (b.error) return setError(b.error.message)
    const spent = new Map(((p.data ?? []) as { budget_id: string; spent: number }[]).map((r) => [r.budget_id, Number(r.spent)]))
    setBudgets((b.data ?? []).map((x) => ({ ...(x as Omit<Budget, 'spent'>), spent: spent.get(x.id) ?? 0 })))
  }, [ws.id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  const openNew = () => {
    setEditing(null)
    setForm({ name: '', category_id: '', currency: ws.base_currency, amount: '', alert: '80' })
    setFormError(null)
    setOpen(true)
  }

  const openEdit = (b: Budget) => {
    setEditing(b)
    setForm({ name: b.name, category_id: b.category_id ?? '', currency: b.currency, amount: String(Number(b.amount)), alert: String(b.alert_percent) })
    setFormError(null)
    setOpen(true)
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    const a = parseAmount(form.amount, form.currency)
    if (a.error) return setFormError(`Limit: ${a.error}`)
    const alert = Number(form.alert)
    if (!Number.isInteger(alert) || alert < 1 || alert > 100) return setFormError('Alert must be between 1 and 100 percent')
    const catName = categories.find((c) => c.id === form.category_id)?.name
    const payload = {
      name: form.name.trim() || catName || 'All spending',
      category_id: form.category_id || null,
      currency: form.currency,
      amount: a.value,
      alert_percent: alert,
    }
    setBusy(true)
    const { error: err } = editing ? await supabase.from('budgets').update(payload).eq('id', editing.id) : await supabase.from('budgets').insert({ ...payload, workspace_id: ws.id })
    setBusy(false)
    if (err) return setFormError(err.message)
    setOpen(false)
    load()
  }

  const remove = async (b: Budget) => {
    const { error: err } = await supabase.from('budgets').delete().eq('id', b.id)
    if (err) setError(err.message)
    load()
  }

  const month = new Date().toLocaleString(undefined, { month: 'long', year: 'numeric' })

  return (
    <div>
      <PageTitle
        title="Budgets"
        text={`Monthly spending limits for ${month}. Each budget counts expenses in its own currency only.`}
        action={
          canManage && (
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" /> New budget
            </Button>
          )
        }
      />
      {error && (
        <div className="mb-4">
          <Notice kind="error">{error}</Notice>
        </div>
      )}

      {!budgets ? (
        <LoadingBlock />
      ) : budgets.length === 0 ? (
        <EmptyState icon={<Gauge className="h-5 w-5" />} title="No budgets yet" text="Set a monthly limit for food, transport or all spending, and see when you get close." action={canManage && <Button onClick={openNew}>Create a budget</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {budgets.map((b) => {
            const pct = Math.round((b.spent / Number(b.amount)) * 100)
            const over = pct >= 100
            const warn = !over && pct >= b.alert_percent
            const cat = categories.find((c) => c.id === b.category_id)
            return (
              <Card key={b.id} className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 truncate font-semibold text-ink">
                      {cat && <span className="h-2.5 w-2.5 rounded-full" style={{ background: cat.color }} />}
                      {b.name}
                    </p>
                    <p className="text-xs text-muted">{cat ? cat.name : 'All expense categories'}</p>
                  </div>
                  {over ? <Badge tone="danger">Over budget</Badge> : warn ? <Badge tone="warning">Almost there</Badge> : <Badge tone="success">On track</Badge>}
                </div>
                <div className="mt-4 flex items-baseline justify-between">
                  <p className="text-xl font-bold text-ink">{formatMoney(b.spent, b.currency)}</p>
                  <p className="text-sm text-muted">of {formatMoney(b.amount, b.currency)}</p>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface-2">
                  <div className={`h-full rounded-full transition-all duration-700 ${over ? 'bg-danger-500' : warn ? 'bg-warning-500' : 'bg-accent-500'}`} style={{ width: `${Math.min(100, pct)}%` }} />
                </div>
                <p className={`mt-1.5 flex items-center gap-1 text-xs ${over ? 'text-danger-500' : warn ? 'text-warning-500' : 'text-muted'}`}>
                  {(over || warn) && <AlertTriangle className="h-3.5 w-3.5" />}
                  {over ? `${formatMoney(b.spent - Number(b.amount), b.currency)} over the limit` : `${pct}% used · ${formatMoney(Number(b.amount) - b.spent, b.currency)} left`}
                </p>
                {canManage && (
                  <div className="mt-4 flex gap-1 border-t border-line pt-3">
                    <Button size="sm" variant="ghost" onClick={() => openEdit(b)}>
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button size="sm" variant="ghost" className="!text-danger-500" onClick={() => remove(b)}>
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </Button>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit budget' : 'New budget'}>
        <form onSubmit={save} className="space-y-4" noValidate>
          {formError && <Notice kind="error">{formError}</Notice>}
          <SelectField label="Category" value={form.category_id} onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}>
            <option value="">All expenses</option>
            {categories
              .filter((c) => c.kind === 'expense' && !c.is_archived)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </SelectField>
          <Field label="Name (optional)" name="b-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} maxLength={60} placeholder="Uses the category name" />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Currency" value={form.currency} onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))}>
              {CURRENCY_CODES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </SelectField>
            <Field label="Monthly limit" name="b-amount" inputMode="decimal" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} />
          </div>
          <Field label="Warn me at (% used)" name="b-alert" inputMode="numeric" value={form.alert} onChange={(e) => setForm((f) => ({ ...f, alert: e.target.value }))} />
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Saving...' : editing ? 'Save changes' : 'Create budget'}
          </Button>
        </form>
      </Modal>
    </div>
  )
}
