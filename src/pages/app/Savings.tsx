import { CalendarDays, Minus, PiggyBank, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Badge, Card, EmptyState, LoadingBlock, Modal, PageTitle, SelectField, TextAreaField } from '../../components/ui/kit'
import { Field, Notice } from '../auth/AuthShell'
import { COLORS, CURRENCY_CODES, formatMoney, parseAmount } from '../../lib/money'
import { supabase } from '../../lib/supabase'
import { formatDate } from '../../lib/types'
import { useWorkspace } from '../../lib/workspace'

type Goal = {
  id: string
  name: string
  currency: string
  target_amount: number
  target_date: string | null
  color: string
  notes: string | null
  status: 'active' | 'completed' | 'archived'
  saved: number
}

type Contribution = { id: string; kind: 'deposit' | 'withdraw'; amount: number; contributed_on: string; note: string | null }

export default function Savings() {
  const { current, can } = useWorkspace()
  const ws = current!.workspace
  const canManage = can('savings.manage')
  const [goals, setGoals] = useState<Goal[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [goalOpen, setGoalOpen] = useState(false)
  const [goalForm, setGoalForm] = useState({ name: '', currency: ws.base_currency, target: '', date: '', color: COLORS[1], notes: '' })
  const [contrib, setContrib] = useState<{ goal: Goal; kind: 'deposit' | 'withdraw' } | null>(null)
  const [contribForm, setContribForm] = useState({ amount: '', date: new Date().toISOString().slice(0, 10), note: '' })
  const [history, setHistory] = useState<{ goal: Goal; rows: Contribution[] } | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [g, p] = await Promise.all([
      supabase.from('savings_goals').select('*').eq('workspace_id', ws.id).neq('status', 'archived').order('created_at'),
      supabase.from('savings_progress').select('goal_id, saved').eq('workspace_id', ws.id),
    ])
    if (g.error) return setError(g.error.message)
    const saved = new Map((p.data ?? []).map((r) => [r.goal_id as string, Number(r.saved)]))
    setGoals((g.data ?? []).map((x) => ({ ...(x as Omit<Goal, 'saved'>), saved: saved.get(x.id) ?? 0 })))
  }, [ws.id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  const createGoal = async (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (!goalForm.name.trim()) return setFormError('Give the goal a name')
    const t = parseAmount(goalForm.target, goalForm.currency)
    if (t.error) return setFormError(`Target: ${t.error}`)
    setBusy(true)
    const { error: err } = await supabase.from('savings_goals').insert({
      workspace_id: ws.id,
      name: goalForm.name.trim(),
      currency: goalForm.currency,
      target_amount: t.value,
      target_date: goalForm.date || null,
      color: goalForm.color,
      notes: goalForm.notes.trim() || null,
    })
    setBusy(false)
    if (err) return setFormError(err.message)
    setGoalOpen(false)
    setGoalForm({ name: '', currency: ws.base_currency, target: '', date: '', color: COLORS[1], notes: '' })
    load()
  }

  const addContribution = async (e: FormEvent) => {
    e.preventDefault()
    if (!contrib) return
    setFormError(null)
    const a = parseAmount(contribForm.amount, contrib.goal.currency)
    if (a.error) return setFormError(a.error)
    setBusy(true)
    const { error: err } = await supabase.from('savings_contributions').insert({
      goal_id: contrib.goal.id,
      workspace_id: ws.id,
      kind: contrib.kind,
      amount: a.value,
      contributed_on: contribForm.date,
      note: contribForm.note.trim() || null,
    })
    setBusy(false)
    if (err) return setFormError(err.message)
    setContrib(null)
    setContribForm({ amount: '', date: new Date().toISOString().slice(0, 10), note: '' })
    load()
  }

  const openHistory = async (goal: Goal) => {
    const { data } = await supabase.from('savings_contributions').select('id, kind, amount, contributed_on, note').eq('goal_id', goal.id).order('contributed_on', { ascending: false }).order('created_at', { ascending: false })
    setHistory({ goal, rows: (data ?? []) as Contribution[] })
  }

  const removeContribution = async (id: string) => {
    if (!history) return
    const { error: err } = await supabase.from('savings_contributions').delete().eq('id', id)
    if (err) return setError(err.message)
    openHistory(history.goal)
    load()
  }

  const setStatus = async (goal: Goal, status: Goal['status']) => {
    const { error: err } = await supabase.from('savings_goals').update({ status }).eq('id', goal.id)
    if (err) setError(err.message)
    load()
  }

  return (
    <div>
      <PageTitle
        title="Savings goals"
        text="Set aside money for the things that matter. Goals track what you have put aside, in their own currency."
        action={
          canManage && (
            <Button onClick={() => setGoalOpen(true)}>
              <Plus className="h-4 w-4" /> New goal
            </Button>
          )
        }
      />
      {error && (
        <div className="mb-4">
          <Notice kind="error">{error}</Notice>
        </div>
      )}

      {!goals ? (
        <LoadingBlock />
      ) : goals.length === 0 ? (
        <EmptyState icon={<PiggyBank className="h-5 w-5" />} title="No savings goals yet" text="A new laptop, an emergency fund, a trip home. Create a goal and add to it over time." action={canManage && <Button onClick={() => setGoalOpen(true)}>Create a goal</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {goals.map((g) => {
            const pct = Math.min(100, Math.round((g.saved / Number(g.target_amount)) * 100))
            const left = Number(g.target_amount) - g.saved
            return (
              <Card key={g.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">{g.name}</p>
                    {g.target_date && (
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                        <CalendarDays className="h-3.5 w-3.5" /> By {formatDate(g.target_date)}
                      </p>
                    )}
                  </div>
                  {g.status === 'completed' ? <Badge tone="success">Completed</Badge> : pct >= 100 ? <Badge tone="success">Reached</Badge> : <Badge>{g.currency}</Badge>}
                </div>
                <p className="mt-4 font-display text-2xl font-bold text-ink">{formatMoney(g.saved, g.currency)}</p>
                <p className="text-xs text-muted">of {formatMoney(g.target_amount, g.currency)}</p>
                <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-surface-2">
                  <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, background: g.color }} />
                </div>
                <p className="mt-1.5 text-xs text-muted">{pct >= 100 ? 'Goal reached' : `${pct}% · ${formatMoney(left, g.currency)} to go`}</p>
                <div className="mt-auto pt-4">
                <div className="flex flex-wrap items-center gap-1 border-t border-line pt-3">
                  {canManage && g.status === 'active' && (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => setContrib({ goal: g, kind: 'deposit' })}>
                        <Plus className="h-3.5 w-3.5" /> Add
                      </Button>
                      <Button size="sm" variant="ghost" disabled={g.saved <= 0} onClick={() => setContrib({ goal: g, kind: 'withdraw' })}>
                        <Minus className="h-3.5 w-3.5" /> Withdraw
                      </Button>
                    </>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => openHistory(g)}>
                    History
                  </Button>
                  {canManage && (
                    <select
                      value=""
                      onChange={(e) => e.target.value && setStatus(g, e.target.value as Goal['status'])}
                      aria-label="Goal actions"
                      className="ml-auto h-9 rounded-lg border border-line bg-surface px-2 text-xs text-muted"
                    >
                      <option value="">More</option>
                      {g.status === 'active' ? <option value="completed">Mark completed</option> : <option value="active">Reopen</option>}
                      <option value="archived">Archive</option>
                    </select>
                  )}
                </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <Modal open={goalOpen} onClose={() => setGoalOpen(false)} title="New savings goal">
        <form onSubmit={createGoal} className="space-y-4" noValidate>
          {formError && <Notice kind="error">{formError}</Notice>}
          <Field label="Goal name" name="goal-name" value={goalForm.name} onChange={(e) => setGoalForm((f) => ({ ...f, name: e.target.value }))} maxLength={60} placeholder="Emergency fund" />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Currency" value={goalForm.currency} onChange={(e) => setGoalForm((f) => ({ ...f, currency: e.target.value }))}>
              {CURRENCY_CODES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </SelectField>
            <Field label="Target amount" name="goal-target" inputMode="decimal" value={goalForm.target} onChange={(e) => setGoalForm((f) => ({ ...f, target: e.target.value }))} placeholder="30000" />
          </div>
          <Field label="Target date (optional)" name="goal-date" type="date" value={goalForm.date} onChange={(e) => setGoalForm((f) => ({ ...f, date: e.target.value }))} />
          <div className="flex flex-wrap gap-2">
            {COLORS.map((c) => (
              <button key={c} type="button" aria-label={`Color ${c}`} onClick={() => setGoalForm((f) => ({ ...f, color: c }))} className={`h-7 w-7 rounded-full ${goalForm.color === c ? 'ring-2 ring-brand-500 ring-offset-2 ring-offset-surface' : ''}`} style={{ background: c }} />
            ))}
          </div>
          <TextAreaField label="Notes (optional)" value={goalForm.notes} onChange={(e) => setGoalForm((f) => ({ ...f, notes: e.target.value }))} maxLength={500} />
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Creating...' : 'Create goal'}
          </Button>
        </form>
      </Modal>

      <Modal open={contrib !== null} onClose={() => setContrib(null)} title={contrib?.kind === 'withdraw' ? `Withdraw from ${contrib?.goal.name}` : `Add to ${contrib?.goal.name}`}>
        <form onSubmit={addContribution} className="space-y-4" noValidate>
          {formError && <Notice kind="error">{formError}</Notice>}
          <Field label={`Amount (${contrib?.goal.currency})`} name="c-amount" inputMode="decimal" value={contribForm.amount} onChange={(e) => setContribForm((f) => ({ ...f, amount: e.target.value }))} autoFocus />
          <Field label="Date" name="c-date" type="date" value={contribForm.date} onChange={(e) => setContribForm((f) => ({ ...f, date: e.target.value }))} />
          <Field label="Note (optional)" name="c-note" value={contribForm.note} onChange={(e) => setContribForm((f) => ({ ...f, note: e.target.value }))} maxLength={200} />
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Saving...' : contrib?.kind === 'withdraw' ? 'Withdraw' : 'Add to goal'}
          </Button>
        </form>
      </Modal>

      <Modal open={history !== null} onClose={() => setHistory(null)} title={`${history?.goal.name ?? ''} history`}>
        {history?.rows.length === 0 ? (
          <p className="text-sm text-muted">Nothing added yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {history?.rows.map((r) => (
              <li key={r.id} className="flex items-center justify-between py-3">
                <div>
                  <p className={`text-sm font-semibold ${r.kind === 'deposit' ? 'text-accent-600 dark:text-accent-400' : 'text-danger-500'}`}>
                    {r.kind === 'deposit' ? '+' : '-'}
                    {formatMoney(r.amount, history.goal.currency)}
                  </p>
                  <p className="text-xs text-muted">
                    {formatDate(r.contributed_on)}
                    {r.note && ` · ${r.note}`}
                  </p>
                </div>
                {canManage && (
                  <button type="button" onClick={() => removeContribution(r.id)} aria-label="Remove" className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-danger-500/10 hover:text-danger-500">
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  )
}
