import { BellRing, Check, Pencil, Plus, Repeat, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Badge, Card, EmptyState, LoadingBlock, Modal, PageTitle, SelectField, TextAreaField } from '../../components/ui/kit'
import { Field, Notice } from '../auth/AuthShell'
import { CURRENCY_CODES, formatMoney, parseAmount } from '../../lib/money'
import { dueLabel, formatDay, localToday, REPEAT_LABELS, reminderState, useReminders, type Reminder } from '../../lib/reminders'
import { supabase } from '../../lib/supabase'
import { errorMessage } from '../../lib/types'
import { useWorkspace } from '../../lib/workspace'

type CardOption = { id: string; nickname: string; last4: string; is_archived: boolean }

const blank = (currency: string) => ({ id: null as string | null, title: '', amount: '', currency, due: localToday(), repeat: 'none', days: '3', card: '', notes: '' })

export default function Reminders() {
  const { current, can } = useWorkspace()
  const ws = current!.workspace
  const canManage = can('reminders.manage')
  const { reminders, error: loadError, reload } = useReminders(ws.id)
  const [cards, setCards] = useState<CardOption[]>([])
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(blank(ws.base_currency))
  const [formError, setFormError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState<Reminder | null>(null)

  useEffect(() => {
    if (!can('cards.view')) return
    supabase.rpc('list_cards', { p_workspace: ws.id }).then(({ data }) => setCards((data ?? []) as CardOption[]))
  }, [ws.id, can])

  const cardLabel = (id: string | null) => {
    const c = cards.find((x) => x.id === id)
    return c ? `${c.nickname} •••• ${c.last4}` : null
  }

  const openNew = () => {
    setFormError(null)
    setForm(blank(ws.base_currency))
    setOpen(true)
  }

  const openEdit = (r: Reminder) => {
    setFormError(null)
    setForm({ id: r.id, title: r.title, amount: r.amount === null ? '' : String(r.amount), currency: r.currency, due: r.due_date, repeat: r.repeat_every, days: String(r.remind_days_before), card: r.card_id ?? '', notes: r.notes ?? '' })
    setOpen(true)
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (!form.title.trim()) return setFormError('Give the reminder a title')
    if (!form.due) return setFormError('Choose a due date')
    let amount: string | null = null
    if (form.amount.trim()) {
      const a = parseAmount(form.amount, form.currency)
      if (a.error) return setFormError(a.error)
      amount = a.value
    }
    const days = Number(form.days)
    if (!Number.isInteger(days) || days < 0 || days > 60) return setFormError('Remind me between 0 and 60 days before')
    const row = {
      title: form.title.trim(),
      amount,
      currency: form.currency,
      due_date: form.due,
      repeat_every: form.repeat,
      remind_days_before: days,
      card_id: form.card || null,
      notes: form.notes.trim() || null,
    }
    setBusy(true)
    const { error: err } = form.id
      ? await supabase.from('payment_reminders').update(row).eq('id', form.id)
      : await supabase.from('payment_reminders').insert({ ...row, workspace_id: ws.id })
    setBusy(false)
    if (err) return setFormError(errorMessage(err))
    setOpen(false)
    reload()
  }

  const markPaid = async (r: Reminder) => {
    setError(null)
    const { error: err } = await supabase.rpc('mark_reminder_paid', { p_id: r.id, p_paid_on: localToday() })
    if (err) setError(err.message)
    reload()
  }

  const reopen = async (r: Reminder) => {
    const { error: err } = await supabase.from('payment_reminders').update({ status: 'active' }).eq('id', r.id)
    if (err) setError(err.message)
    reload()
  }

  const remove = async () => {
    if (!removing) return
    setBusy(true)
    const { error: err } = await supabase.from('payment_reminders').delete().eq('id', removing.id)
    setBusy(false)
    if (err) setError(err.message)
    setRemoving(null)
    reload()
  }

  const active = (reminders ?? []).filter((r) => r.status === 'active')
  const attention = active.filter((r) => reminderState(r) !== 'upcoming')
  const upcoming = active.filter((r) => reminderState(r) === 'upcoming')
  const done = (reminders ?? []).filter((r) => r.status === 'done')

  const row = (r: Reminder) => {
    const state = reminderState(r)
    const card = cardLabel(r.card_id)
    return (
      <div key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate font-semibold text-ink">{r.title}</p>
            {r.status === 'active' && <Badge tone={state === 'overdue' ? 'danger' : state === 'upcoming' ? 'neutral' : 'warning'}>{dueLabel(r.due_date)}</Badge>}
            {r.status === 'done' && <Badge tone="success">Paid</Badge>}
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
            <span>{formatDay(r.due_date)}</span>
            {r.repeat_every !== 'none' && (
              <span className="inline-flex items-center gap-1">
                <Repeat className="h-3 w-3" /> {REPEAT_LABELS[r.repeat_every]}
              </span>
            )}
            {card && <span>{card}</span>}
            {r.last_paid_on && <span>Last paid {formatDay(r.last_paid_on)}</span>}
          </p>
        </div>
        {r.amount !== null && <p className="whitespace-nowrap font-semibold text-ink">{formatMoney(r.amount, r.currency)}</p>}
        {canManage && (
          <div className="flex items-center gap-1">
            {r.status === 'active' ? (
              <Button size="sm" variant="secondary" onClick={() => markPaid(r)}>
                <Check className="h-3.5 w-3.5" /> Paid
              </Button>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => reopen(r)}>
                Reopen
              </Button>
            )}
            <button type="button" onClick={() => openEdit(r)} aria-label={`Edit ${r.title}`} className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink">
              <Pencil className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setRemoving(r)} aria-label={`Delete ${r.title}`} className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-danger-500/10 hover:text-danger-500">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    )
  }

  const section = (title: string, list: Reminder[]) =>
    list.length > 0 && (
      <section className="mt-8 first:mt-0">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">{title}</h2>
        <Card className="divide-y divide-line">{list.map(row)}</Card>
      </section>
    )

  return (
    <div>
      <PageTitle
        title="Payment reminders"
        text="Never miss a bill. Reminders show up here and on your dashboard before the due date."
        action={
          canManage && (
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" /> New reminder
            </Button>
          )
        }
      />
      {(error || loadError) && (
        <div className="mb-4">
          <Notice kind="error">{error ?? loadError}</Notice>
        </div>
      )}
      {!reminders ? (
        <LoadingBlock />
      ) : reminders.length === 0 ? (
        <EmptyState icon={<BellRing className="h-5 w-5" />} title="No reminders yet" text="Add rent, a loan installment, a subscription or a card bill and get reminded before it is due." action={canManage && <Button onClick={openNew}>Add a reminder</Button>} />
      ) : (
        <>
          {section('Needs attention', attention)}
          {section('Upcoming', upcoming)}
          {section('Paid', done)}
        </>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={form.id ? 'Edit reminder' : 'New reminder'}>
        <form onSubmit={save} className="space-y-4" noValidate>
          {formError && <Notice kind="error">{formError}</Notice>}
          <Field label="Title" name="rem-title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} maxLength={80} placeholder="Rent" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Amount (optional)" name="rem-amount" inputMode="decimal" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} placeholder="45000" />
            <SelectField label="Currency" value={form.currency} onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))}>
              {CURRENCY_CODES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </SelectField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Due date" name="rem-due" type="date" value={form.due} onChange={(e) => setForm((f) => ({ ...f, due: e.target.value }))} />
            <SelectField label="Repeats" value={form.repeat} onChange={(e) => setForm((f) => ({ ...f, repeat: e.target.value }))}>
              {Object.entries(REPEAT_LABELS).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </SelectField>
          </div>
          <Field label="Remind me this many days before" name="rem-days" type="number" min={0} max={60} value={form.days} onChange={(e) => setForm((f) => ({ ...f, days: e.target.value }))} />
          {cards.length > 0 && (
            <SelectField label="Pay with card (optional)" value={form.card} onChange={(e) => setForm((f) => ({ ...f, card: e.target.value }))}>
              <option value="">None</option>
              {cards
                .filter((c) => !c.is_archived || c.id === form.card)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nickname} •••• {c.last4}
                  </option>
                ))}
            </SelectField>
          )}
          <TextAreaField label="Notes (optional)" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} maxLength={500} />
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Saving...' : form.id ? 'Save changes' : 'Create reminder'}
          </Button>
        </form>
      </Modal>

      <Modal open={removing !== null} onClose={() => setRemoving(null)} title="Delete this reminder?">
        <p className="text-sm text-muted">{removing?.title} will be removed for good.</p>
        <div className="mt-5 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => setRemoving(null)}>
            Keep it
          </Button>
          <Button className="flex-1 !bg-danger-500 hover:!bg-danger-500/90" disabled={busy} onClick={remove}>
            {busy ? 'Deleting...' : 'Delete'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}
