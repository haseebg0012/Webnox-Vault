import { Archive, CreditCard, Pencil, Plus, ShieldCheck, Trash2, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Badge, Card, EmptyState, LoadingBlock, Modal, PageTitle, SelectField, TextAreaField } from '../../components/ui/kit'
import { Field, Notice } from '../auth/AuthShell'
import { useWorkspaceLists } from '../../lib/finance'
import { CURRENCY_CODES, formatMoney, parseAmount } from '../../lib/money'
import { supabase } from '../../lib/supabase'
import { errorMessage } from '../../lib/types'
import { formatDay, localToday } from '../../lib/reminders'
import { useWorkspace } from '../../lib/workspace'

type PaymentCard = {
  id: string
  nickname: string
  bank: string
  last4: string
  card_type: 'debit' | 'credit' | 'prepaid'
  network: string | null
  account_id: string | null
  is_archived: boolean
}

type CardPayment = {
  id: string
  card_id: string
  merchant: string
  amount: number
  currency: string
  paid_on: string
  is_online: boolean
  note: string | null
}

const NETWORKS = [
  { value: '', label: 'Not set' },
  { value: 'visa', label: 'Visa' },
  { value: 'mastercard', label: 'Mastercard' },
  { value: 'unionpay', label: 'UnionPay' },
  { value: 'amex', label: 'American Express' },
  { value: 'other', label: 'Other' },
]

const emptyCard = { id: null as string | null, nickname: '', bank: '', last4: '', type: 'debit', network: '', account: '' }

export default function Cards() {
  const { current, can } = useWorkspace()
  const ws = current!.workspace
  const canManage = can('cards.manage')
  const { accounts } = useWorkspaceLists(ws.id)
  const [cards, setCards] = useState<PaymentCard[] | null>(null)
  const [payments, setPayments] = useState<CardPayment[]>([])
  const [error, setError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [cardOpen, setCardOpen] = useState(false)
  const [cardForm, setCardForm] = useState(emptyCard)
  const [payOpen, setPayOpen] = useState(false)
  const [payForm, setPayForm] = useState({ card: '', merchant: '', amount: '', currency: ws.base_currency, date: localToday(), online: true, note: '' })
  const [removing, setRemoving] = useState<PaymentCard | null>(null)

  const load = useCallback(async () => {
    const [c, p] = await Promise.all([
      supabase.rpc('list_cards', { p_workspace: ws.id }),
      supabase.from('card_payments').select('*').eq('workspace_id', ws.id).order('paid_on', { ascending: false }).order('created_at', { ascending: false }).limit(50),
    ])
    if (c.error) return setError(c.error.message)
    setCards((c.data ?? []) as PaymentCard[])
    setPayments((p.data ?? []) as CardPayment[])
  }, [ws.id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  const cardById = new Map((cards ?? []).map((c) => [c.id, c]))
  const activeCards = (cards ?? []).filter((c) => !c.is_archived)

  const openNew = () => {
    setFormError(null)
    setCardForm(emptyCard)
    setCardOpen(true)
  }

  const openEdit = (c: PaymentCard) => {
    setFormError(null)
    setCardForm({ id: c.id, nickname: c.nickname, bank: c.bank, last4: c.last4, type: c.card_type, network: c.network ?? '', account: c.account_id ?? '' })
    setCardOpen(true)
  }

  const saveCard = async (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (!cardForm.nickname.trim()) return setFormError('Give the card a short nickname')
    if (!cardForm.bank.trim()) return setFormError('Enter the bank name')
    if (!/^[0-9]{4}$/.test(cardForm.last4)) return setFormError('Enter exactly the last 4 digits')
    setBusy(true)
    const { error: err } = await supabase.rpc('save_card', {
      p_workspace: ws.id,
      p_id: cardForm.id,
      p_nickname: cardForm.nickname,
      p_bank: cardForm.bank,
      p_last4: cardForm.last4,
      p_card_type: cardForm.type,
      p_network: cardForm.network || null,
      p_account: cardForm.account || null,
    })
    setBusy(false)
    if (err) return setFormError(err.message)
    setCardOpen(false)
    load()
  }

  const archive = async (c: PaymentCard) => {
    const { error: err } = await supabase.rpc('set_card_archived', { p_id: c.id, p_archived: !c.is_archived })
    if (err) setError(err.message)
    load()
  }

  const deleteCard = async () => {
    if (!removing) return
    setBusy(true)
    const { error: err } = await supabase.rpc('delete_card', { p_id: removing.id })
    setBusy(false)
    if (err) setError(err.message)
    setRemoving(null)
    load()
  }

  const openPayment = () => {
    setFormError(null)
    setPayForm({ card: activeCards[0]?.id ?? '', merchant: '', amount: '', currency: ws.base_currency, date: localToday(), online: true, note: '' })
    setPayOpen(true)
  }

  const savePayment = async (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (!payForm.card) return setFormError('Choose the card you paid with')
    if (!payForm.merchant.trim()) return setFormError('Enter where you paid')
    const a = parseAmount(payForm.amount, payForm.currency)
    if (a.error) return setFormError(a.error)
    setBusy(true)
    const { error: err } = await supabase.from('card_payments').insert({
      workspace_id: ws.id,
      card_id: payForm.card,
      merchant: payForm.merchant.trim(),
      amount: a.value,
      currency: payForm.currency,
      paid_on: payForm.date,
      is_online: payForm.online,
      note: payForm.note.trim() || null,
    })
    setBusy(false)
    if (err) return setFormError(errorMessage(err))
    setPayOpen(false)
    load()
  }

  const removePayment = async (id: string) => {
    const { error: err } = await supabase.from('card_payments').delete().eq('id', id)
    if (err) setError(err.message)
    load()
  }

  return (
    <div>
      <PageTitle
        title="Cards"
        text="Keep track of the cards you use and what you pay with them. Only the bank and the last 4 digits are stored."
        action={
          canManage && (
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" /> Add card
            </Button>
          )
        }
      />
      <div className="mb-5 flex items-start gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent-600" />
        <p>Never enter a full card number, expiry date or CVV. The bank name and last 4 digits are encrypted before they are saved.</p>
      </div>
      {error && (
        <div className="mb-4">
          <Notice kind="error">{error}</Notice>
        </div>
      )}

      {!cards ? (
        <LoadingBlock />
      ) : cards.length === 0 ? (
        <EmptyState icon={<CreditCard className="h-5 w-5" />} title="No cards yet" text="Add a debit or credit card by its nickname, bank and last 4 digits." action={canManage && <Button onClick={openNew}>Add a card</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {cards.map((c) => {
            const linked = accounts.find((a) => a.id === c.account_id)
            return (
              <Card key={c.id} className={`flex flex-col p-5 ${c.is_archived ? 'opacity-60' : ''}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">{c.nickname}</p>
                    <p className="truncate text-sm text-muted">{c.bank}</p>
                  </div>
                  <Badge tone={c.card_type === 'credit' ? 'warning' : 'brand'}>{c.card_type}</Badge>
                </div>
                <p className="mt-5 font-display text-2xl font-bold tracking-widest text-ink">
                  •••• {c.last4}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {[NETWORKS.find((n) => n.value === c.network)?.label, linked ? `Linked to ${linked.name}` : null, c.is_archived ? 'Archived' : null].filter((x) => x && x !== 'Not set').join(' · ') || 'No extra details'}
                </p>
                {canManage && (
                  <div className="mt-4 flex flex-wrap items-center gap-1 border-t border-line pt-3">
                    <Button size="sm" variant="ghost" onClick={() => openEdit(c)}>
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => archive(c)}>
                      {c.is_archived ? <Undo2 className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />} {c.is_archived ? 'Restore' : 'Archive'}
                    </Button>
                    <button type="button" onClick={() => setRemoving(c)} aria-label={`Delete ${c.nickname}`} className="ml-auto grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-danger-500/10 hover:text-danger-500">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {cards && cards.length > 0 && (
        <section className="mt-10">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-ink">Payment history</h2>
            {canManage && activeCards.length > 0 && (
              <Button size="sm" variant="secondary" onClick={openPayment}>
                <Plus className="h-3.5 w-3.5" /> Log a payment
              </Button>
            )}
          </div>
          {payments.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">No payments logged yet. Log online or in store payments to keep a history by card.</p>
          ) : (
            <Card className="divide-y divide-line">
              {payments.map((p) => {
                const c = cardById.get(p.card_id)
                return (
                  <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{p.merchant}</p>
                      <p className="truncate text-xs text-muted">
                        {formatDay(p.paid_on)} · {c ? `${c.nickname} •••• ${c.last4}` : 'Card removed'} · {p.is_online ? 'Online' : 'In person'}
                        {p.note && ` · ${p.note}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <p className="whitespace-nowrap text-sm font-semibold text-ink">{formatMoney(p.amount, p.currency)}</p>
                      {canManage && (
                        <button type="button" onClick={() => removePayment(p.id)} aria-label="Remove payment" className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-danger-500/10 hover:text-danger-500">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </Card>
          )}
        </section>
      )}

      <Modal open={cardOpen} onClose={() => setCardOpen(false)} title={cardForm.id ? 'Edit card' : 'Add a card'}>
        <form onSubmit={saveCard} className="space-y-4" noValidate>
          {formError && <Notice kind="error">{formError}</Notice>}
          <Field label="Nickname" name="card-nick" value={cardForm.nickname} onChange={(e) => setCardForm((f) => ({ ...f, nickname: e.target.value }))} maxLength={40} placeholder="Everyday debit" />
          <Field label="Bank" name="card-bank" value={cardForm.bank} onChange={(e) => setCardForm((f) => ({ ...f, bank: e.target.value }))} maxLength={60} placeholder="Meezan Bank" />
          <Field label="Last 4 digits" name="card-last4" inputMode="numeric" autoComplete="off" value={cardForm.last4} onChange={(e) => setCardForm((f) => ({ ...f, last4: e.target.value.replace(/\D/g, '').slice(0, 4) }))} placeholder="1234" />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Type" value={cardForm.type} onChange={(e) => setCardForm((f) => ({ ...f, type: e.target.value }))}>
              <option value="debit">Debit</option>
              <option value="credit">Credit</option>
              <option value="prepaid">Prepaid</option>
            </SelectField>
            <SelectField label="Network" value={cardForm.network} onChange={(e) => setCardForm((f) => ({ ...f, network: e.target.value }))}>
              {NETWORKS.map((n) => (
                <option key={n.value} value={n.value}>
                  {n.label}
                </option>
              ))}
            </SelectField>
          </div>
          <SelectField label="Linked account (optional)" value={cardForm.account} onChange={(e) => setCardForm((f) => ({ ...f, account: e.target.value }))}>
            <option value="">None</option>
            {accounts
              .filter((a) => !a.is_archived)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.currency})
                </option>
              ))}
          </SelectField>
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Saving...' : cardForm.id ? 'Save changes' : 'Add card'}
          </Button>
        </form>
      </Modal>

      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Log a card payment">
        <form onSubmit={savePayment} className="space-y-4" noValidate>
          {formError && <Notice kind="error">{formError}</Notice>}
          <SelectField label="Card" value={payForm.card} onChange={(e) => setPayForm((f) => ({ ...f, card: e.target.value }))}>
            {activeCards.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nickname} •••• {c.last4}
              </option>
            ))}
          </SelectField>
          <Field label="Paid to" name="pay-merchant" value={payForm.merchant} onChange={(e) => setPayForm((f) => ({ ...f, merchant: e.target.value }))} maxLength={80} placeholder="Netflix" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Amount" name="pay-amount" inputMode="decimal" value={payForm.amount} onChange={(e) => setPayForm((f) => ({ ...f, amount: e.target.value }))} placeholder="9.99" />
            <SelectField label="Currency" value={payForm.currency} onChange={(e) => setPayForm((f) => ({ ...f, currency: e.target.value }))}>
              {CURRENCY_CODES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </SelectField>
          </div>
          <Field label="Date" name="pay-date" type="date" value={payForm.date} onChange={(e) => setPayForm((f) => ({ ...f, date: e.target.value }))} />
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={payForm.online} onChange={(e) => setPayForm((f) => ({ ...f, online: e.target.checked }))} className="h-4 w-4 accent-brand-600" />
            This was an online payment
          </label>
          <TextAreaField label="Note (optional)" value={payForm.note} onChange={(e) => setPayForm((f) => ({ ...f, note: e.target.value }))} maxLength={300} />
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Saving...' : 'Save payment'}
          </Button>
        </form>
      </Modal>

      <Modal open={removing !== null} onClose={() => setRemoving(null)} title="Delete this card?">
        <p className="text-sm text-muted">
          {removing?.nickname} •••• {removing?.last4} will be removed together with its payment history. This cannot be undone. Archive it instead if you only want it out of the way.
        </p>
        <div className="mt-5 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => setRemoving(null)}>
            Keep it
          </Button>
          <Button className="flex-1 !bg-danger-500 hover:!bg-danger-500/90" disabled={busy} onClick={deleteCard}>
            {busy ? 'Deleting...' : 'Delete card'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}
