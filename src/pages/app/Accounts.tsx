import { Archive, ArchiveRestore, Banknote, Bitcoin, CreditCard, Landmark, Pencil, Plus, Smartphone, Trash2, Wallet } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Badge, Card, EmptyState, LoadingBlock, Modal, PageTitle, SelectField, TextAreaField } from '../../components/ui/kit'
import { Field, Notice } from '../auth/AuthShell'
import { useWorkspaceLists, type Account } from '../../lib/finance'
import { ACCOUNT_TYPES, COLORS, CURRENCY_CODES, CURRENCY_META, formatMoney, parseAmount } from '../../lib/money'
import { supabase } from '../../lib/supabase'
import { useWorkspace } from '../../lib/workspace'

const TYPE_ICONS: Record<string, typeof Wallet> = {
  cash: Banknote,
  bank: Landmark,
  digital_wallet: Smartphone,
  crypto_wallet: Bitcoin,
  card: CreditCard,
  other: Wallet,
}

const blank = { name: '', type: 'cash', currency: 'TRY', opening_balance: '0', institution: '', color: COLORS[0], notes: '' }

export default function Accounts() {
  const { current, can } = useWorkspace()
  const ws = current!.workspace
  const { accounts, loading, error, reload } = useWorkspaceLists(ws.id)
  const canManage = can('accounts.manage')
  const [showArchived, setShowArchived] = useState(false)
  const [editing, setEditing] = useState<Account | null>(null)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ ...blank, currency: ws.base_currency })
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const visible = accounts.filter((a) => showArchived || !a.is_archived)
  const totals = useMemo(() => {
    const map = new Map<string, number>()
    accounts.filter((a) => !a.is_archived).forEach((a) => map.set(a.currency, (map.get(a.currency) ?? 0) + Number(a.balance)))
    return [...map.entries()]
  }, [accounts])

  const openNew = () => {
    setEditing(null)
    setForm({ ...blank, currency: ws.base_currency })
    setFormError(null)
    setOpen(true)
  }

  const openEdit = (a: Account) => {
    setEditing(a)
    setForm({ name: a.name, type: a.type, currency: a.currency, opening_balance: String(Number(a.opening_balance)), institution: a.institution ?? '', color: a.color, notes: a.notes ?? '' })
    setFormError(null)
    setOpen(true)
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (!form.name.trim()) return setFormError('Give the account a name')
    const negative = form.opening_balance.trim().startsWith('-')
    const ob = parseAmount(form.opening_balance.replace('-', ''), form.currency, { allowZero: true })
    if (ob.error) return setFormError(`Opening balance: ${ob.error}`)
    const payload = {
      name: form.name.trim(),
      type: form.type,
      currency: form.currency,
      opening_balance: negative ? `-${ob.value}` : ob.value,
      institution: form.institution.trim() || null,
      color: form.color,
      notes: form.notes.trim() || null,
    }
    setBusy(true)
    const { error: err } = editing
      ? await supabase.from('accounts').update(payload).eq('id', editing.id)
      : await supabase.from('accounts').insert({ ...payload, workspace_id: ws.id })
    setBusy(false)
    if (err) return setFormError(err.message)
    setOpen(false)
    reload()
  }

  const toggleArchive = async (a: Account) => {
    setActionError(null)
    const { error: err } = await supabase.from('accounts').update({ is_archived: !a.is_archived }).eq('id', a.id)
    if (err) setActionError(err.message)
    reload()
  }

  const remove = async (a: Account) => {
    setActionError(null)
    const { error: err } = await supabase.from('accounts').delete().eq('id', a.id)
    if (err) setActionError('This account has transactions, so it can only be archived.')
    reload()
  }

  return (
    <div>
      <PageTitle
        title="Accounts and wallets"
        text="Cash, banks, digital and crypto wallets. Balances come from your transactions."
        action={
          canManage && (
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" /> New account
            </Button>
          )
        }
      />

      {(error || actionError) && (
        <div className="mb-4">
          <Notice kind="error">{error ?? actionError}</Notice>
        </div>
      )}

      {totals.length > 0 && (
        <div className="mb-6 flex gap-3 overflow-x-auto pb-1">
          {totals.map(([cur, total]) => (
            <Card key={cur} className="min-w-[160px] shrink-0 p-4">
              <p className="text-xs text-muted">
                {CURRENCY_META[cur]?.flag} Total {cur}
              </p>
              <p className={`mt-1 text-lg font-bold ${total < 0 ? 'text-danger-500' : 'text-ink'}`}>{formatMoney(total, cur)}</p>
            </Card>
          ))}
        </div>
      )}

      {loading ? (
        <LoadingBlock />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-5 w-5" />}
          title="No accounts yet"
          text="Add the places your money lives: a cash wallet, a bank account or a crypto wallet."
          action={canManage && <Button onClick={openNew}>Add your first account</Button>}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((a) => {
            const Icon = TYPE_ICONS[a.type] ?? Wallet
            return (
              <Card key={a.id} className={`p-5 ${a.is_archived ? 'opacity-60' : ''}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white" style={{ background: a.color }}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{a.name}</p>
                      <p className="truncate text-xs text-muted">
                        {ACCOUNT_TYPES.find((t) => t.value === a.type)?.label}
                        {a.institution && ` · ${a.institution}`}
                      </p>
                    </div>
                  </div>
                  <Badge>{a.currency}</Badge>
                </div>
                <p className={`mt-5 font-display text-2xl font-bold ${a.balance < 0 ? 'text-danger-500' : 'text-ink'}`}>{formatMoney(a.balance, a.currency)}</p>
                <div className="mt-1 flex items-center justify-between">
                  <Link to={`/app/transactions?account=${a.id}`} className="text-xs text-muted hover:text-brand-600">
                    {a.transaction_count} transactions
                  </Link>
                  {a.is_archived && <Badge tone="warning">Archived</Badge>}
                </div>
                {canManage && (
                  <div className="mt-4 flex gap-1 border-t border-line pt-3">
                    <Button size="sm" variant="ghost" onClick={() => openEdit(a)}>
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => toggleArchive(a)}>
                      {a.is_archived ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />} {a.is_archived ? 'Restore' : 'Archive'}
                    </Button>
                    {a.transaction_count === 0 && (
                      <Button size="sm" variant="ghost" className="!text-danger-500" onClick={() => remove(a)}>
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </Button>
                    )}
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {accounts.some((a) => a.is_archived) && (
        <button type="button" onClick={() => setShowArchived((v) => !v)} className="mt-6 text-sm font-medium text-muted hover:text-ink">
          {showArchived ? 'Hide archived accounts' : 'Show archived accounts'}
        </button>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit account' : 'New account'}>
        <form onSubmit={save} className="space-y-4" noValidate>
          {formError && <Notice kind="error">{formError}</Notice>}
          <Field label="Name" name="acc-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} maxLength={60} placeholder="Ziraat Bank, Cash wallet..." />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Type" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
              {ACCOUNT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </SelectField>
            <SelectField label="Currency" value={form.currency} disabled={Boolean(editing && editing.transaction_count > 0)} onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))}>
              {CURRENCY_CODES.map((c) => (
                <option key={c} value={c}>
                  {c} · {CURRENCY_META[c].name}
                </option>
              ))}
            </SelectField>
          </div>
          <Field
            label={`Opening balance (${form.currency})`}
            name="acc-ob"
            inputMode="decimal"
            value={form.opening_balance}
            onChange={(e) => setForm((f) => ({ ...f, opening_balance: e.target.value }))}
          />
          <Field label="Bank or provider (optional)" name="acc-inst" value={form.institution} onChange={(e) => setForm((f) => ({ ...f, institution: e.target.value }))} maxLength={80} />
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">Color</span>
            <div className="flex flex-wrap gap-2">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Color ${c}`}
                  onClick={() => setForm((f) => ({ ...f, color: c }))}
                  className={`h-8 w-8 rounded-full transition ${form.color === c ? 'ring-2 ring-brand-500 ring-offset-2 ring-offset-surface' : ''}`}
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>
          <TextAreaField label="Notes (optional)" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} maxLength={500} />
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Saving...' : editing ? 'Save changes' : 'Create account'}
          </Button>
        </form>
      </Modal>
    </div>
  )
}
