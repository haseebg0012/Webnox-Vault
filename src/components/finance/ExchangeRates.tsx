import { ArrowRightLeft, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Notice, Field } from '../../pages/auth/AuthShell'
import { CURRENCY_CODES } from '../../lib/money'
import { supabase } from '../../lib/supabase'
import { formatDate } from '../../lib/types'
import { Button } from '../ui/Button'
import { Card, SelectField } from '../ui/kit'

type Rate = { id: string; from_currency: string; to_currency: string; rate: number; rate_date: string }

export function ExchangeRates({ workspaceId, baseCurrency }: { workspaceId: string; baseCurrency: string }) {
  const [rates, setRates] = useState<Rate[]>([])
  const [form, setForm] = useState({ from: CURRENCY_CODES.find((c) => c !== baseCurrency) ?? 'USD', to: baseCurrency, rate: '', date: new Date().toISOString().slice(0, 10) })
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { data } = await supabase.from('exchange_rates').select('id, from_currency, to_currency, rate, rate_date').eq('workspace_id', workspaceId).order('rate_date', { ascending: false }).limit(30)
    setRates((data ?? []) as Rate[])
  }, [workspaceId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  const add = async (e: FormEvent) => {
    e.preventDefault()
    setMsg(null)
    if (form.from === form.to) return setMsg({ kind: 'error', text: 'Choose two different currencies' })
    const r = form.rate.trim()
    if (!/^\d+(\.\d{1,10})?$/.test(r) || Number(r) <= 0) return setMsg({ kind: 'error', text: 'Enter a valid rate, like 34.25' })
    setBusy(true)
    const { error } = await supabase
      .from('exchange_rates')
      .upsert({ workspace_id: workspaceId, from_currency: form.from, to_currency: form.to, rate: r, rate_date: form.date }, { onConflict: 'workspace_id,from_currency,to_currency,rate_date' })
    setBusy(false)
    if (error) return setMsg({ kind: 'error', text: error.message })
    setMsg({ kind: 'success', text: 'Rate saved. Totals in your base currency now use it.' })
    setForm((f) => ({ ...f, rate: '' }))
    load()
  }

  const remove = async (id: string) => {
    await supabase.from('exchange_rates').delete().eq('id', id)
    load()
  }

  return (
    <Card className="mt-6 p-6">
      <h2 className="flex items-center gap-2 font-semibold text-ink">
        <ArrowRightLeft className="h-4 w-4 text-muted" /> Exchange rates
      </h2>
      <p className="mt-1 text-sm text-muted">
        Used only to show combined totals in {baseCurrency}. Your transactions always keep their own currency. Old rates are kept as history.
      </p>
      <form onSubmit={add} className="mt-5 grid gap-3 sm:grid-cols-[1fr_1fr_1fr_1fr_auto] sm:items-end">
        <SelectField label="1 unit of" value={form.from} onChange={(e) => setForm((f) => ({ ...f, from: e.target.value }))}>
          {CURRENCY_CODES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </SelectField>
        <Field label="equals" name="rate" inputMode="decimal" value={form.rate} onChange={(e) => setForm((f) => ({ ...f, rate: e.target.value }))} placeholder="34.25" />
        <SelectField label="Currency" value={form.to} onChange={(e) => setForm((f) => ({ ...f, to: e.target.value }))}>
          {CURRENCY_CODES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </SelectField>
        <Field label="Date" name="rate-date" type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
        <Button type="submit" disabled={busy}>
          Save
        </Button>
      </form>
      {msg && (
        <div className="mt-3">
          <Notice kind={msg.kind}>{msg.text}</Notice>
        </div>
      )}
      {rates.length > 0 && (
        <ul className="mt-5 divide-y divide-line">
          {rates.map((r) => (
            <li key={r.id} className="flex items-center justify-between py-2.5 text-sm">
              <span className="text-ink">
                1 {r.from_currency} = {Number(r.rate)} {r.to_currency}
              </span>
              <span className="flex items-center gap-3 text-xs text-muted">
                {formatDate(r.rate_date)}
                <button type="button" onClick={() => remove(r.id)} aria-label="Delete rate" className="grid h-7 w-7 place-items-center rounded-lg hover:bg-danger-500/10 hover:text-danger-500">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
