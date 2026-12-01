import { Archive, ArchiveRestore, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card, LoadingBlock, PageTitle, SelectField } from '../../components/ui/kit'
import { Field, Notice } from '../auth/AuthShell'
import { useWorkspaceLists } from '../../lib/finance'
import { COLORS } from '../../lib/money'
import { supabase } from '../../lib/supabase'
import { useWorkspace } from '../../lib/workspace'

export default function Categories() {
  const { current } = useWorkspace()
  const ws = current!.workspace
  const { categories, loading, reload } = useWorkspaceLists(ws.id)
  const [form, setForm] = useState({ name: '', kind: 'expense', color: COLORS[2] })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const add = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!form.name.trim()) return setError('Enter a category name')
    setBusy(true)
    const { error: err } = await supabase.from('transaction_categories').insert({ workspace_id: ws.id, name: form.name.trim(), kind: form.kind, color: form.color })
    setBusy(false)
    if (err) return setError(err.message.includes('duplicate') ? 'A category with this name already exists' : err.message)
    setForm((f) => ({ ...f, name: '' }))
    reload()
  }

  const toggle = async (id: string, archived: boolean) => {
    const { error: err } = await supabase.from('transaction_categories').update({ is_archived: !archived }).eq('id', id)
    if (err) setError(err.message)
    reload()
  }

  return (
    <div>
      <PageTitle title="Categories" text="Group your income and expenses. Archived categories stay on old transactions." />
      <Card className="mb-6 p-5">
        <form onSubmit={add} className="grid gap-3 sm:grid-cols-[1fr_160px_auto] sm:items-end">
          <Field label="New category" name="cat-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} maxLength={40} placeholder="Groceries, Fuel, Tips..." />
          <SelectField label="Type" value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </SelectField>
          <Button type="submit" disabled={busy}>
            <Plus className="h-4 w-4" /> Add
          </Button>
        </form>
        <div className="mt-3 flex flex-wrap gap-2">
          {COLORS.map((c) => (
            <button key={c} type="button" aria-label={`Color ${c}`} onClick={() => setForm((f) => ({ ...f, color: c }))} className={`h-7 w-7 rounded-full ${form.color === c ? 'ring-2 ring-brand-500 ring-offset-2 ring-offset-surface' : ''}`} style={{ background: c }} />
          ))}
        </div>
        {error && (
          <div className="mt-3">
            <Notice kind="error">{error}</Notice>
          </div>
        )}
      </Card>

      {loading ? (
        <LoadingBlock />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {(['expense', 'income'] as const).map((kind) => (
            <Card key={kind} className="p-5">
              <h2 className="mb-3 font-semibold capitalize text-ink">{kind}</h2>
              <ul className="divide-y divide-line">
                {categories
                  .filter((c) => c.kind === kind)
                  .map((c) => (
                    <li key={c.id} className={`flex items-center justify-between py-2.5 ${c.is_archived ? 'opacity-50' : ''}`}>
                      <span className="flex items-center gap-2.5 text-sm text-ink">
                        <span className="h-3 w-3 rounded-full" style={{ background: c.color }} />
                        {c.name}
                      </span>
                      <button type="button" onClick={() => toggle(c.id, c.is_archived)} className="flex items-center gap-1 text-xs font-medium text-muted hover:text-ink">
                        {c.is_archived ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                        {c.is_archived ? 'Restore' : 'Archive'}
                      </button>
                    </li>
                  ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
