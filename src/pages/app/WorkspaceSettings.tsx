import { History, ImagePlus } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ExchangeRates } from '../../components/finance/ExchangeRates'
import { Button } from '../../components/ui/Button'
import { Card, PageTitle, SelectField, TextAreaField } from '../../components/ui/kit'
import { Field, Notice } from '../auth/AuthShell'
import { supabase } from '../../lib/supabase'
import { formatDate } from '../../lib/types'
import { CURRENCY_CODES, CURRENCY_META } from '../../lib/money'
import { useWorkspace } from '../../lib/workspace'

type AuditRow = { id: number; action: string; created_at: string; actor: { full_name: string | null; email: string } | null }

const ACTION_LABELS: Record<string, string> = {
  'member.invited': 'Invited a member',
  'member.invite_revoked': 'Revoked an invitation',
  'member.joined': 'Member joined',
  'member.role_changed': 'Changed a member role',
  'member.removed': 'Removed a member',
  'member.left': 'Member left',
  'workspace.settings_updated': 'Updated workspace settings',
  'workspace.ownership_transferred': 'Transferred ownership',
  'workspace.request_approved': 'Workspace created',
  'workspace.created': 'Workspace created',
  'workspace.suspended': 'Workspace suspended',
  'workspace.reactivated': 'Workspace reactivated',
}

function timezones() {
  try {
    return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf('timeZone')
  } catch {
    return ['UTC', 'Europe/Istanbul', 'Asia/Karachi', 'Europe/London', 'America/New_York']
  }
}

export default function WorkspaceSettings() {
  const { current, refresh } = useWorkspace()
  const ws = current!.workspace
  const zones = useMemo(timezones, [])
  const [form, setForm] = useState({
    name: ws.name,
    description: ws.description ?? '',
    base_currency: ws.base_currency,
    timezone: ws.timezone,
    date_format: ws.date_format,
    number_format: ws.number_format,
  })
  const [status, setStatus] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [audit, setAudit] = useState<AuditRow[]>([])

  useEffect(() => {
    let cancelled = false
    supabase
      .from('audit_logs')
      .select('id, action, created_at, actor:profiles!audit_logs_actor_id_fkey(full_name, email)')
      .eq('workspace_id', ws.id)
      .order('created_at', { ascending: false })
      .limit(15)
      .then(({ data }) => {
        if (!cancelled) setAudit((data ?? []) as unknown as AuditRow[])
      })
    return () => {
      cancelled = true
    }
  }, [ws.id, ws.name])

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setStatus(null)
    if (form.name.trim().length < 2) return setStatus({ kind: 'error', text: 'Workspace name must be at least 2 characters.' })
    setSaving(true)
    const { error } = await supabase
      .from('workspaces')
      .update({ ...form, name: form.name.trim(), description: form.description.trim() || null })
      .eq('id', ws.id)
    setSaving(false)
    if (error) return setStatus({ kind: 'error', text: error.message })
    setStatus({ kind: 'success', text: 'Settings saved.' })
    refresh()
  }

  const uploadLogo = async (file: File) => {
    setStatus(null)
    if (file.size > 2 * 1024 * 1024) return setStatus({ kind: 'error', text: 'Logo must be smaller than 2 MB.' })
    setUploading(true)
    const ext = file.name.split('.').pop()?.toLowerCase() ?? 'png'
    const path = `${ws.id}/logo-${Date.now()}.${ext}`
    const { error: upErr } = await supabase.storage.from('workspace-logos').upload(path, file, { upsert: false, contentType: file.type })
    if (upErr) {
      setUploading(false)
      return setStatus({ kind: 'error', text: upErr.message })
    }
    const { data } = supabase.storage.from('workspace-logos').getPublicUrl(path)
    const { error } = await supabase.from('workspaces').update({ logo_url: data.publicUrl }).eq('id', ws.id)
    setUploading(false)
    if (error) return setStatus({ kind: 'error', text: error.message })
    setStatus({ kind: 'success', text: 'Logo updated.' })
    refresh()
  }

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  return (
    <div>
      <PageTitle title="Workspace settings" text="These settings apply to everyone in this workspace." />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card className="p-6">
          <form onSubmit={save} className="space-y-5" noValidate>
            {status && <Notice kind={status.kind}>{status.text}</Notice>}

            <div className="flex items-center gap-4">
              {ws.logo_url ? (
                <img src={ws.logo_url} alt="Workspace logo" className="h-16 w-16 rounded-2xl object-cover" />
              ) : (
                <span className="grid h-16 w-16 place-items-center rounded-2xl bg-brand-600 text-2xl font-bold text-white">{ws.name.charAt(0).toUpperCase()}</span>
              )}
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line px-4 py-2 text-sm font-medium text-ink hover:border-brand-300">
                <ImagePlus className="h-4 w-4" /> {uploading ? 'Uploading...' : 'Change logo'}
                <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" disabled={uploading} onChange={(e) => e.target.files?.[0] && uploadLogo(e.target.files[0])} />
              </label>
            </div>

            <Field label="Workspace name" name="ws-name" value={form.name} onChange={set('name')} maxLength={80} />
            <TextAreaField label="Description" value={form.description} onChange={set('description')} maxLength={500} placeholder="What is this workspace for?" />

            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField label="Base currency" value={form.base_currency} onChange={set('base_currency')}>
                {CURRENCY_CODES.map((c) => (
                  <option key={c} value={c}>
                    {c} · {CURRENCY_META[c].name}
                  </option>
                ))}
              </SelectField>
              <SelectField label="Time zone" value={form.timezone} onChange={set('timezone')}>
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </SelectField>
              <SelectField label="Date format" value={form.date_format} onChange={set('date_format')}>
                {['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </SelectField>
              <SelectField label="Number format" value={form.number_format} onChange={set('number_format')}>
                {['1,234.56', '1.234,56', '1 234,56'].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </SelectField>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save changes'}
              </Button>
            </div>
          </form>
        </Card>

        <Card className="p-6">
          <h2 className="flex items-center gap-2 font-semibold text-ink">
            <History className="h-4 w-4 text-muted" /> Recent activity
          </h2>
          {audit.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No activity yet.</p>
          ) : (
            <ul className="mt-4 space-y-4">
              {audit.map((a) => (
                <li key={a.id} className="text-sm">
                  <p className="text-ink">{ACTION_LABELS[a.action] ?? a.action}</p>
                  <p className="text-xs text-muted">
                    {a.actor?.full_name ?? a.actor?.email ?? 'System'} · {formatDate(a.created_at, true)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <ExchangeRates workspaceId={ws.id} baseCurrency={ws.base_currency} />
    </div>
  )
}
