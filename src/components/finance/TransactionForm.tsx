import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Notice, Field } from '../../pages/auth/AuthShell'
import type { Account, Category, Transaction } from '../../lib/finance'
import { PAYMENT_METHODS, formatMoney, parseAmount, toLocalInput } from '../../lib/money'
import { supabase } from '../../lib/supabase'
import { Button } from '../ui/Button'
import { Modal, SelectField, TextAreaField } from '../ui/kit'

type TxType = 'income' | 'expense' | 'transfer'

const TYPE_TABS: { value: TxType; label: string; icon: typeof ArrowUpRight; tone: string }[] = [
  { value: 'expense', label: 'Expense', icon: ArrowDownLeft, tone: 'bg-danger-500 text-white' },
  { value: 'income', label: 'Income', icon: ArrowUpRight, tone: 'bg-accent-500 text-white' },
  { value: 'transfer', label: 'Transfer', icon: ArrowLeftRight, tone: 'bg-brand-600 text-white' },
]

export function TransactionForm({
  open,
  onClose,
  onSaved,
  workspaceId,
  accounts,
  categories,
  editing,
  defaultType = 'expense',
}: {
  open: boolean
  onClose: () => void
  onSaved: () => void
  workspaceId: string
  accounts: Account[]
  categories: Category[]
  editing?: Transaction | null
  defaultType?: TxType
}) {
  const active = useMemo(() => accounts.filter((a) => !a.is_archived || a.id === editing?.account_id || a.id === editing?.to_account_id), [accounts, editing])
  const [type, setType] = useState<TxType>(defaultType)
  const [form, setForm] = useState({ account_id: '', to_account_id: '', amount: '', to_amount: '', category_id: '', occurred_at: toLocalInput(new Date()), description: '', notes: '', payment_method: '' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    if (editing) {
      setType(editing.type)
      setForm({
        account_id: editing.account_id,
        to_account_id: editing.to_account_id ?? '',
        amount: String(Number(editing.amount)),
        to_amount: editing.to_amount ? String(Number(editing.to_amount)) : '',
        category_id: editing.category_id ?? '',
        occurred_at: toLocalInput(new Date(editing.occurred_at)),
        description: editing.description ?? '',
        notes: editing.notes ?? '',
        payment_method: editing.payment_method ?? '',
      })
    } else {
      setType(defaultType)
      const first = active.find((a) => !a.is_archived)
      setForm({ account_id: first?.id ?? '', to_account_id: '', amount: '', to_amount: '', category_id: '', occurred_at: toLocalInput(new Date()), description: '', notes: '', payment_method: '' })
    }
    setError(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing])

  const from = accounts.find((a) => a.id === form.account_id)
  const to = accounts.find((a) => a.id === form.to_account_id)
  const crossCurrency = type === 'transfer' && from && to && from.currency !== to.currency
  const cats = categories.filter((c) => c.kind === type && (!c.is_archived || c.id === form.category_id))
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!from) return setError('Choose an account')
    const amt = parseAmount(form.amount, from.currency)
    if (amt.error) return setError(amt.error)
    let toAmount: string | null = null
    if (type === 'transfer') {
      if (!to) return setError('Choose the account to transfer to')
      if (to.id === from.id) return setError('Choose two different accounts')
      if (crossCurrency) {
        const t = parseAmount(form.to_amount, to.currency)
        if (t.error) return setError(`Received amount: ${t.error}`)
        toAmount = t.value
      }
    }
    if (!form.occurred_at) return setError('Choose a date')

    const payload = {
      workspace_id: workspaceId,
      type,
      account_id: from.id,
      amount: amt.value,
      category_id: type === 'transfer' ? null : form.category_id || null,
      to_account_id: type === 'transfer' ? to!.id : null,
      to_amount: toAmount,
      occurred_at: new Date(form.occurred_at).toISOString(),
      description: form.description.trim() || null,
      notes: form.notes.trim() || null,
      payment_method: type === 'transfer' ? null : form.payment_method || null,
    }

    setBusy(true)
    const { workspace_id: _ws, ...updatePayload } = payload
    void _ws
    const { error: err } = editing
      ? await supabase.from('transactions').update(updatePayload).eq('id', editing.id)
      : await supabase.from('transactions').insert(payload)
    setBusy(false)
    if (err) return setError(err.message)
    onSaved()
    onClose()
  }

  const rate =
    crossCurrency && form.amount && form.to_amount && Number(form.amount) > 0
      ? `1 ${from!.currency} = ${(Number(form.to_amount) / Number(form.amount)).toFixed(4)} ${to!.currency}`
      : null

  return (
    <Modal open={open} onClose={onClose} title={editing ? 'Edit transaction' : 'New transaction'}>
      {accounts.filter((a) => !a.is_archived).length === 0 && !editing ? (
        <Notice kind="error">Create an account first. Every transaction belongs to an account.</Notice>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-surface-2 p-1">
            {TYPE_TABS.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => {
                  setType(t.value)
                  setForm((f) => ({ ...f, category_id: '' }))
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition ${type === t.value ? t.tone : 'text-muted hover:text-ink'}`}
              >
                <t.icon className="h-4 w-4" /> {t.label}
              </button>
            ))}
          </div>

          {error && <Notice kind="error">{error}</Notice>}

          <SelectField label={type === 'transfer' ? 'From account' : 'Account'} value={form.account_id} onChange={set('account_id')}>
            <option value="">Choose account</option>
            {active.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {formatMoney(a.balance, a.currency)}
              </option>
            ))}
          </SelectField>

          <Field
            label={`Amount${from ? ` (${from.currency})` : ''}`}
            name="amount"
            inputMode="decimal"
            value={form.amount}
            onChange={set('amount')}
            placeholder="0.00"
            autoFocus
          />

          {type === 'transfer' && (
            <>
              <SelectField label="To account" value={form.to_account_id} onChange={set('to_account_id')}>
                <option value="">Choose account</option>
                {active
                  .filter((a) => a.id !== form.account_id)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} · {a.currency}
                    </option>
                  ))}
              </SelectField>
              {crossCurrency && (
                <div>
                  <Field label={`Amount received (${to!.currency})`} name="to_amount" inputMode="decimal" value={form.to_amount} onChange={set('to_amount')} placeholder="0.00" />
                  {rate && <p className="mt-1.5 text-xs text-muted">Rate used: {rate}. It is saved with this transfer.</p>}
                </div>
              )}
            </>
          )}

          {type !== 'transfer' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField label="Category" value={form.category_id} onChange={set('category_id')}>
                <option value="">Uncategorised</option>
                {cats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </SelectField>
              <SelectField label="Payment method" value={form.payment_method} onChange={set('payment_method')}>
                <option value="">Not set</option>
                {PAYMENT_METHODS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </SelectField>
            </div>
          )}

          <Field label="Date and time" name="occurred_at" type="datetime-local" value={form.occurred_at} onChange={set('occurred_at')} />
          <Field label="Description" name="description" value={form.description} onChange={set('description')} maxLength={140} placeholder={type === 'income' ? 'Salary for November' : type === 'expense' ? 'Groceries' : 'Move to savings'} />
          <TextAreaField label="Notes (optional)" value={form.notes} onChange={set('notes')} maxLength={1000} />

          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Saving...' : editing ? 'Save changes' : `Add ${type}`}
          </Button>
        </form>
      )}
    </Modal>
  )
}
