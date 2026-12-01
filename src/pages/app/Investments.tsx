import { LineChart, Pencil, Plus, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Badge, Card, EmptyState, LoadingBlock, Modal, PageTitle, SelectField, TextAreaField } from '../../components/ui/kit'
import { Field, Notice } from '../auth/AuthShell'
import { CURRENCY_CODES, INVESTMENT_TYPES, formatMoney, parseAmount } from '../../lib/money'
import { supabase } from '../../lib/supabase'
import { formatDate } from '../../lib/types'
import { useWorkspace } from '../../lib/workspace'

type Investment = {
  id: string
  name: string
  type: string
  currency: string
  quantity: number | null
  invested_amount: number
  current_value: number
  purchase_date: string | null
  valuation_date: string
  status: 'active' | 'sold'
  notes: string | null
}
type Valuation = { id: string; value: number; valued_on: string; note: string | null }

const blank = (cur: string) => ({ name: '', type: 'stocks', currency: cur, quantity: '', invested: '', current: '', purchase_date: '', notes: '' })

export default function Investments() {
  const { current, can } = useWorkspace()
  const ws = current!.workspace
  const canManage = can('investments.manage')
  const [items, setItems] = useState<Investment[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Investment | null>(null)
  const [form, setForm] = useState(blank(ws.base_currency))
  const [valuing, setValuing] = useState<Investment | null>(null)
  const [valForm, setValForm] = useState({ value: '', date: new Date().toISOString().slice(0, 10), note: '' })
  const [history, setHistory] = useState<Valuation[]>([])
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [showSold, setShowSold] = useState(false)

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.from('investments').select('*').eq('workspace_id', ws.id).order('created_at', { ascending: false })
    if (err) return setError(err.message)
    setItems((data ?? []) as Investment[])
  }, [ws.id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  const totals = useMemo(() => {
    const m = new Map<string, { invested: number; value: number }>()
    ;(items ?? [])
      .filter((i) => i.status === 'active')
      .forEach((i) => {
        const t = m.get(i.currency) ?? { invested: 0, value: 0 }
        t.invested += Number(i.invested_amount)
        t.value += Number(i.current_value)
        m.set(i.currency, t)
      })
    return [...m.entries()]
  }, [items])

  const openNew = () => {
    setEditing(null)
    setForm(blank(ws.base_currency))
    setFormError(null)
    setOpen(true)
  }

  const openEdit = (i: Investment) => {
    setEditing(i)
    setForm({
      name: i.name,
      type: i.type,
      currency: i.currency,
      quantity: i.quantity != null ? String(Number(i.quantity)) : '',
      invested: String(Number(i.invested_amount)),
      current: String(Number(i.current_value)),
      purchase_date: i.purchase_date ?? '',
      notes: i.notes ?? '',
    })
    setFormError(null)
    setOpen(true)
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (!form.name.trim()) return setFormError('Give the investment a name')
    const inv = parseAmount(form.invested, form.currency, { allowZero: true })
    if (inv.error) return setFormError(`Amount invested: ${inv.error}`)
    const cur = editing ? { value: null, error: null } : parseAmount(form.current || form.invested, form.currency, { allowZero: true })
    if (cur.error) return setFormError(`Current value: ${cur.error}`)
    let qty: string | null = null
    if (form.quantity.trim()) {
      if (!/^\d+(\.\d{1,8})?$/.test(form.quantity.trim())) return setFormError('Quantity must be a number')
      qty = form.quantity.trim()
    }
    const payload = {
      name: form.name.trim(),
      type: form.type,
      quantity: qty,
      invested_amount: inv.value,
      purchase_date: form.purchase_date || null,
      notes: form.notes.trim() || null,
    }
    setBusy(true)
    const { error: err } = editing
      ? await supabase.from('investments').update(payload).eq('id', editing.id)
      : await supabase.from('investments').insert({ ...payload, workspace_id: ws.id, currency: form.currency, current_value: cur.value })
    setBusy(false)
    if (err) return setFormError(err.message)
    setOpen(false)
    load()
  }

  const openValuation = async (i: Investment) => {
    setValuing(i)
    setValForm({ value: '', date: new Date().toISOString().slice(0, 10), note: '' })
    setFormError(null)
    const { data } = await supabase.from('investment_valuations').select('id, value, valued_on, note').eq('investment_id', i.id).order('valued_on', { ascending: false }).limit(20)
    setHistory((data ?? []) as Valuation[])
  }

  const saveValuation = async (e: FormEvent) => {
    e.preventDefault()
    if (!valuing) return
    setFormError(null)
    const v = parseAmount(valForm.value, valuing.currency, { allowZero: true })
    if (v.error) return setFormError(v.error)
    setBusy(true)
    const { error: err } = await supabase.from('investment_valuations').insert({ investment_id: valuing.id, workspace_id: ws.id, value: v.value, valued_on: valForm.date, note: valForm.note.trim() || null })
    setBusy(false)
    if (err) return setFormError(err.message)
    setValuing(null)
    load()
  }

  const toggleSold = async (i: Investment) => {
    const { error: err } = await supabase.from('investments').update({ status: i.status === 'active' ? 'sold' : 'active' }).eq('id', i.id)
    if (err) setError(err.message)
    load()
  }

  const list = (items ?? []).filter((i) => showSold || i.status === 'active')

  return (
    <div>
      <PageTitle
        title="Investments"
        text="Track what you invested and what it is worth now. Values are updated by you, not live prices."
        action={
          canManage && (
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" /> New investment
            </Button>
          )
        }
      />
      {error && (
        <div className="mb-4">
          <Notice kind="error">{error}</Notice>
        </div>
      )}

      {totals.length > 0 && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {totals.map(([cur, t]) => {
            const pl = t.value - t.invested
            const pct = t.invested > 0 ? (pl / t.invested) * 100 : 0
            return (
              <Card key={cur} className="p-5">
                <p className="text-xs text-muted">Portfolio · {cur}</p>
                <p className="mt-1 text-2xl font-bold text-ink">{formatMoney(t.value, cur)}</p>
                <p className={`mt-1 flex items-center gap-1 text-sm font-semibold ${pl >= 0 ? 'text-accent-600 dark:text-accent-400' : 'text-danger-500'}`}>
                  {pl >= 0 ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
                  {formatMoney(pl, cur, { sign: true })} ({pct.toFixed(1)}%)
                </p>
              </Card>
            )
          })}
        </div>
      )}

      {!items ? (
        <LoadingBlock />
      ) : list.length === 0 ? (
        <EmptyState icon={<LineChart className="h-5 w-5" />} title="No investments yet" text="Stocks, crypto, gold, property or a business. Add what you own and update its value whenever you like." action={canManage && <Button onClick={openNew}>Add an investment</Button>} />
      ) : (
        <Card className="divide-y divide-line">
          {list.map((i) => {
            const pl = Number(i.current_value) - Number(i.invested_amount)
            const pct = Number(i.invested_amount) > 0 ? (pl / Number(i.invested_amount)) * 100 : 0
            return (
              <div key={i.id} className={`flex flex-col gap-3 p-4 md:flex-row md:items-center ${i.status === 'sold' ? 'opacity-60' : ''}`}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-ink">{i.name}</p>
                    <Badge>{INVESTMENT_TYPES.find((t) => t.value === i.type)?.label ?? i.type}</Badge>
                    {i.status === 'sold' && <Badge tone="warning">Sold</Badge>}
                  </div>
                  <p className="mt-0.5 text-xs text-muted">
                    Invested {formatMoney(i.invested_amount, i.currency)}
                    {i.quantity != null && ` · ${Number(i.quantity)} units`} · value updated {formatDate(i.valuation_date)}
                  </p>
                </div>
                <div className="md:text-right">
                  <p className="font-semibold text-ink">{formatMoney(i.current_value, i.currency)}</p>
                  <p className={`text-xs font-semibold ${pl >= 0 ? 'text-accent-600 dark:text-accent-400' : 'text-danger-500'}`}>
                    {formatMoney(pl, i.currency, { sign: true })} ({pct.toFixed(1)}%)
                  </p>
                </div>
                {canManage && (
                  <div className="flex gap-1">
                    <Button size="sm" variant="secondary" onClick={() => openValuation(i)}>
                      <RefreshCw className="h-3.5 w-3.5" /> Value
                    </Button>
                    <button type="button" onClick={() => openEdit(i)} aria-label="Edit" className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <Button size="sm" variant="ghost" onClick={() => toggleSold(i)}>
                      {i.status === 'active' ? 'Mark sold' : 'Reopen'}
                    </Button>
                  </div>
                )}
              </div>
            )
          })}
        </Card>
      )}

      {(items ?? []).some((i) => i.status === 'sold') && (
        <button type="button" onClick={() => setShowSold((v) => !v)} className="mt-4 text-sm font-medium text-muted hover:text-ink">
          {showSold ? 'Hide sold investments' : 'Show sold investments'}
        </button>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit investment' : 'New investment'}>
        <form onSubmit={save} className="space-y-4" noValidate>
          {formError && <Notice kind="error">{formError}</Notice>}
          <Field label="Name" name="inv-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} maxLength={80} placeholder="Bitcoin, BIST 100 fund, Gold..." />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Type" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
              {INVESTMENT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </SelectField>
            <SelectField label="Currency" value={form.currency} disabled={Boolean(editing)} onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))}>
              {CURRENCY_CODES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </SelectField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Amount invested" name="inv-amount" inputMode="decimal" value={form.invested} onChange={(e) => setForm((f) => ({ ...f, invested: e.target.value }))} />
            {!editing && <Field label="Current value" name="inv-current" inputMode="decimal" value={form.current} onChange={(e) => setForm((f) => ({ ...f, current: e.target.value }))} placeholder="Same as invested" />}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Quantity (optional)" name="inv-qty" inputMode="decimal" value={form.quantity} onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))} />
            <Field label="Purchase date (optional)" name="inv-date" type="date" value={form.purchase_date} onChange={(e) => setForm((f) => ({ ...f, purchase_date: e.target.value }))} />
          </div>
          <TextAreaField label="Notes (optional)" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} maxLength={500} />
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Saving...' : editing ? 'Save changes' : 'Add investment'}
          </Button>
        </form>
      </Modal>

      <Modal open={valuing !== null} onClose={() => setValuing(null)} title={`Update value · ${valuing?.name ?? ''}`}>
        <form onSubmit={saveValuation} className="space-y-4" noValidate>
          {formError && <Notice kind="error">{formError}</Notice>}
          <Field label={`Current value (${valuing?.currency})`} name="val-value" inputMode="decimal" value={valForm.value} onChange={(e) => setValForm((f) => ({ ...f, value: e.target.value }))} autoFocus />
          <Field label="Date" name="val-date" type="date" value={valForm.date} onChange={(e) => setValForm((f) => ({ ...f, date: e.target.value }))} />
          <Field label="Note (optional)" name="val-note" value={valForm.note} onChange={(e) => setValForm((f) => ({ ...f, note: e.target.value }))} maxLength={200} />
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Saving...' : 'Save value'}
          </Button>
        </form>
        {history.length > 0 && (
          <div className="mt-6">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Value history</p>
            <ul className="divide-y divide-line">
              {history.map((h) => (
                <li key={h.id} className="flex justify-between py-2 text-sm">
                  <span className="text-muted">
                    {formatDate(h.valued_on)}
                    {h.note && ` · ${h.note}`}
                  </span>
                  <span className="font-medium text-ink">{formatMoney(h.value, valuing!.currency)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Modal>
    </div>
  )
}
