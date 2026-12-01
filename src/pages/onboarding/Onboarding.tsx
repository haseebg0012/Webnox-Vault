import { ArrowRight, Building2, Clock, MailOpen, Plus, User, XCircle } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button, LinkButton } from '../../components/ui/Button'
import { Badge, LoadingBlock, SelectField, TextAreaField } from '../../components/ui/kit'
import { AuthShell, Field, Notice } from '../auth/AuthShell'
import { supabase } from '../../lib/supabase'
import { CURRENCIES, ROLE_LABELS, formatDate, type Role } from '../../lib/types'
import { useWorkspace } from '../../lib/workspace'

type RequestRow = { id: string; name: string; status: 'pending' | 'approved' | 'rejected'; review_note: string | null; created_at: string }
type MyInvite = { token: string; role: Role; expires_at: string; workspace: { name: string } | null }

function Shell({ title, subtitle, children, wide = false }: { title: string; subtitle: string; children: ReactNode; wide?: boolean }) {
  return (
    <AuthShell title={title} subtitle={subtitle}>
      <div className={wide ? '-mx-1' : ''}>{children}</div>
    </AuthShell>
  )
}

export function SelectWorkspacePage() {
  const { memberships, loading, switchTo, profile } = useWorkspace()
  const navigate = useNavigate()
  const [requests, setRequests] = useState<RequestRow[]>([])
  const [invites, setInvites] = useState<MyInvite[]>([])

  useEffect(() => {
    if (!profile) return
    let cancelled = false
    Promise.all([
      supabase.from('workspace_creation_requests').select('id, name, status, review_note, created_at').eq('requested_by', profile.id).order('created_at', { ascending: false }).limit(5),
      supabase.from('workspace_invitations').select('token, role, expires_at, workspace:workspaces(name)').eq('status', 'pending').ilike('email', profile.email),
    ]).then(([r, i]) => {
      if (cancelled) return
      setRequests((r.data ?? []) as RequestRow[])
      setInvites(((i.data ?? []) as unknown as MyInvite[]).filter((x) => new Date(x.expires_at) > new Date()))
    })
    return () => {
      cancelled = true
    }
  }, [profile])

  const open = (id: string) => {
    switchTo(id)
    navigate('/app/dashboard')
  }

  return (
    <Shell title="Your workspaces" subtitle="Choose where you want to work.">
      {loading ? (
        <LoadingBlock />
      ) : (
        <div className="space-y-2">
          {memberships.map((m) => (
            <button
              key={m.workspace.id}
              type="button"
              onClick={() => open(m.workspace.id)}
              className="group flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-3.5 text-left transition hover:border-brand-300 hover:shadow-md"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
                {m.workspace.type === 'personal' ? <User className="h-5 w-5" /> : <Building2 className="h-5 w-5" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-ink">{m.workspace.name}</span>
                <span className="block text-xs text-muted">
                  {m.workspace.type === 'personal' ? 'Personal' : 'Team'} · {ROLE_LABELS[m.role]}
                </span>
              </span>
              {m.workspace.status === 'suspended' ? <Badge tone="danger">Suspended</Badge> : <ArrowRight className="h-4 w-4 text-muted transition group-hover:translate-x-0.5" />}
            </button>
          ))}
        </div>
      )}

      {invites.length > 0 && (
        <div className="mt-6">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Invitations for you</p>
          {invites.map((inv) => (
            <Link key={inv.token} to={`/join-workspace?token=${inv.token}`} className="mb-2 flex items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-3.5 dark:border-brand-800 dark:bg-brand-900/20">
              <MailOpen className="h-5 w-5 text-brand-600" />
              <span className="flex-1 text-sm text-ink">
                Join <b>{inv.workspace?.name}</b> as {ROLE_LABELS[inv.role]}
              </span>
              <ArrowRight className="h-4 w-4 text-brand-600" />
            </Link>
          ))}
        </div>
      )}

      {requests.length > 0 && (
        <div className="mt-6">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Your requests</p>
          <div className="space-y-2">
            {requests.map((r) => (
              <div key={r.id} className="rounded-2xl border border-line p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-ink">{r.name}</p>
                  <Badge tone={r.status === 'approved' ? 'success' : r.status === 'rejected' ? 'danger' : 'warning'}>{r.status}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted">Sent {formatDate(r.created_at)}</p>
                {r.review_note && <p className="mt-1 text-xs text-muted">Note: {r.review_note}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      <LinkButton to="/create-workspace" variant="secondary" className="mt-6 w-full">
        <Plus className="h-4 w-4" /> Request a team workspace
      </LinkButton>
    </Shell>
  )
}

export function CreateWorkspacePage() {
  const [form, setForm] = useState({ name: '', description: '', base_currency: 'USD', reason: '' })
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (form.name.trim().length < 2) return setError('Workspace name must be at least 2 characters.')
    setBusy(true)
    const { error: err } = await supabase.from('workspace_creation_requests').insert({
      name: form.name.trim(),
      description: form.description.trim() || null,
      base_currency: form.base_currency,
      reason: form.reason.trim() || null,
    })
    setBusy(false)
    if (err) {
      setError(err.message.includes('row-level security') ? 'You already have 3 pending requests. Please wait for a review.' : err.message)
      return
    }
    setSent(true)
  }

  if (sent) {
    return (
      <Shell title="Request sent" subtitle="The Webnox Vault team will review it soon.">
        <div className="flex flex-col items-center text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-warning-500/10 text-warning-500">
            <Clock className="h-6 w-6" />
          </span>
          <p className="mt-4 text-sm text-muted">Once approved, the workspace will appear in your workspace list and you will be its owner.</p>
          <LinkButton to="/select-workspace" className="mt-6 w-full">
            Back to my workspaces
          </LinkButton>
        </div>
      </Shell>
    )
  }

  return (
    <Shell title="Request a team workspace" subtitle="Team workspaces are reviewed by the Webnox Vault team before they are created.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <Notice kind="error">{error}</Notice>}
        <Field label="Workspace name" name="ws-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} maxLength={80} placeholder="Family Budget" />
        <SelectField label="Base currency" value={form.base_currency} onChange={(e) => setForm((f) => ({ ...f, base_currency: e.target.value }))}>
          {CURRENCIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code} · {c.name}
            </option>
          ))}
        </SelectField>
        <TextAreaField label="Description (optional)" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} maxLength={500} placeholder="What will this workspace be used for?" />
        <TextAreaField label="Anything the team should know? (optional)" value={form.reason} onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))} maxLength={1000} />
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? 'Sending...' : 'Send request'}
        </Button>
        <Link to="/select-workspace" className="block text-center text-sm text-muted hover:text-ink">
          Cancel
        </Link>
      </form>
    </Shell>
  )
}

export function JoinWorkspacePage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const navigate = useNavigate()
  const { refresh, switchTo, profile } = useWorkspace()
  const [invite, setInvite] = useState<{ workspace_name: string; role: Role; email: string; status: string; expired: boolean } | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!/^[0-9a-f-]{36}$/i.test(token)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setInvite(null)
      return
    }
    supabase.rpc('get_invitation', { p_token: token }).then(({ data }) => {
      const row = Array.isArray(data) ? data[0] : null
      setInvite(row ?? null)
    })
  }, [token])

  const accept = async () => {
    setBusy(true)
    setError(null)
    const { data, error: err } = await supabase.rpc('accept_invitation', { p_token: token })
    setBusy(false)
    if (err) return setError(err.message)
    await refresh()
    switchTo(data as string)
    navigate('/app/dashboard')
  }

  if (invite === undefined) {
    return (
      <Shell title="Checking invitation" subtitle="One moment...">
        <LoadingBlock />
      </Shell>
    )
  }

  const invalid = !invite || invite.status !== 'pending' || invite.expired
  if (invalid) {
    return (
      <Shell title="Invitation not valid" subtitle="This link has expired, was revoked or was already used.">
        <div className="flex flex-col items-center text-center">
          <XCircle className="h-10 w-10 text-danger-500" />
          <p className="mt-3 text-sm text-muted">Ask the workspace owner to send you a new invitation.</p>
          <LinkButton to="/select-workspace" className="mt-6 w-full">
            Go to my workspaces
          </LinkButton>
        </div>
      </Shell>
    )
  }

  const wrongEmail = profile && invite.email.toLowerCase() !== profile.email.toLowerCase()

  return (
    <Shell title={`Join ${invite.workspace_name}`} subtitle={`You were invited as ${ROLE_LABELS[invite.role]}.`}>
      <div className="space-y-4">
        {error && <Notice kind="error">{error}</Notice>}
        {wrongEmail ? (
          <Notice kind="error">
            This invitation was sent to {invite.email}, but you are signed in as {profile?.email}. Sign in with the invited email to accept it.
          </Notice>
        ) : (
          <Button onClick={accept} disabled={busy} className="w-full">
            {busy ? 'Joining...' : 'Accept and join'}
          </Button>
        )}
        <Link to="/select-workspace" className="block text-center text-sm text-muted hover:text-ink">
          Not now
        </Link>
      </div>
    </Shell>
  )
}
