import { AlertTriangle, Building2, CheckCircle2, ClipboardList, Lock, Plus, ScrollText, Search, Users, XCircle } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Avatar, Badge, Card, EmptyState, LoadingBlock, Modal, PageTitle, SelectField, TextAreaField } from '../../components/ui/kit'
import { Field, Notice } from '../auth/AuthShell'
import { supabase } from '../../lib/supabase'
import { CURRENCIES, ROLE_LABELS, formatDate, type Profile, type Role } from '../../lib/types'
import { useAuth } from '../../lib/auth'

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative w-full sm:w-72">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-xl border border-line bg-surface pl-9 pr-3 text-sm text-ink outline-none focus:border-brand-500"
      />
    </div>
  )
}

/* ------------------------------ Overview ------------------------------ */

type Stats = {
  users: number
  users_7d: number
  locked_users: number
  workspaces: number
  team_workspaces: number
  active_workspaces: number
  suspended_workspaces: number
  pending_requests: number
}

export function MasterOverview() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    supabase.rpc('admin_stats').then(({ data, error: err }) => {
      if (err) setError(err.message)
      else setStats(data as Stats)
    })
  }, [])

  const cards = stats
    ? [
        { label: 'Total users', value: stats.users, sub: `+${stats.users_7d} this week`, icon: Users },
        { label: 'Workspaces', value: stats.workspaces, sub: `${stats.team_workspaces} team`, icon: Building2 },
        { label: 'Active workspaces', value: stats.active_workspaces, sub: `${stats.suspended_workspaces} suspended`, icon: CheckCircle2 },
        { label: 'Pending requests', value: stats.pending_requests, sub: 'Waiting for review', icon: ClipboardList, link: '/master/requests' },
        { label: 'Locked or suspended users', value: stats.locked_users, sub: 'Need attention', icon: Lock, link: '/master/users' },
      ]
    : []

  return (
    <div>
      <PageTitle title="Platform overview" text="Everything happening across Webnox Vault." />
      {error && <Notice kind="error">{error}</Notice>}
      {!stats && !error ? (
        <LoadingBlock />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c) => {
            const inner = (
              <Card className="h-full p-5 transition hover:border-brand-300">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-muted">{c.label}</p>
                  <c.icon className="h-4 w-4 text-muted" />
                </div>
                <p className="mt-3 font-display text-3xl font-bold text-ink">{c.value}</p>
                <p className="mt-1 text-xs text-muted">{c.sub}</p>
              </Card>
            )
            return c.link ? (
              <Link key={c.label} to={c.link}>
                {inner}
              </Link>
            ) : (
              <div key={c.label}>{inner}</div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/* ------------------------------ Requests ------------------------------ */

type RequestRow = {
  id: string
  name: string
  description: string | null
  base_currency: string
  reason: string | null
  status: 'pending' | 'approved' | 'rejected'
  review_note: string | null
  created_at: string
  requester: { full_name: string | null; email: string } | null
}

export function MasterRequests() {
  const [tab, setTab] = useState<'pending' | 'approved' | 'rejected'>('pending')
  const [rows, setRows] = useState<RequestRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [action, setAction] = useState<{ row: RequestRow; type: 'approve' | 'reject' } | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setRows(null)
    const { data, error: err } = await supabase
      .from('workspace_creation_requests')
      .select('id, name, description, base_currency, reason, status, review_note, created_at, requester:profiles!workspace_creation_requests_requested_by_fkey(full_name, email)')
      .eq('status', tab)
      .order('created_at', { ascending: false })
    if (err) setError(err.message)
    setRows((data ?? []) as unknown as RequestRow[])
  }, [tab])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  const submit = async () => {
    if (!action) return
    setBusy(true)
    setError(null)
    const { error: err } =
      action.type === 'approve'
        ? await supabase.rpc('approve_workspace_request', { p_request: action.row.id, p_note: note || null })
        : await supabase.rpc('reject_workspace_request', { p_request: action.row.id, p_note: note })
    setBusy(false)
    if (err) return setError(err.message)
    setAction(null)
    setNote('')
    load()
  }

  return (
    <div>
      <PageTitle title="Workspace requests" text="Approve or reject requests for new team workspaces." />
      <div className="mb-4 flex gap-1 rounded-xl border border-line bg-surface p-1 sm:w-fit">
        {(['pending', 'approved', 'rejected'] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} className={`flex-1 rounded-lg px-4 py-1.5 text-sm font-medium capitalize sm:flex-none ${tab === t ? 'bg-brand-600 text-white' : 'text-muted hover:text-ink'}`}>
            {t}
          </button>
        ))}
      </div>
      {error && (
        <div className="mb-4">
          <Notice kind="error">{error}</Notice>
        </div>
      )}
      {!rows ? (
        <LoadingBlock />
      ) : rows.length === 0 ? (
        <EmptyState icon={<ClipboardList className="h-5 w-5" />} title={`No ${tab} requests`} />
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <Card key={r.id} className="p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-ink">{r.name}</p>
                    <Badge tone="brand">{r.base_currency}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted">
                    By {r.requester?.full_name ?? 'Unknown'} ({r.requester?.email}) · {formatDate(r.created_at, true)}
                  </p>
                  {r.description && <p className="mt-2 text-sm text-ink">{r.description}</p>}
                  {r.reason && <p className="mt-1 text-sm text-muted">Note from user: {r.reason}</p>}
                  {r.review_note && <p className="mt-1 text-sm text-muted">Review note: {r.review_note}</p>}
                </div>
                {r.status === 'pending' && (
                  <div className="flex shrink-0 gap-2">
                    <Button size="sm" onClick={() => setAction({ row: r, type: 'approve' })}>
                      <CheckCircle2 className="h-4 w-4" /> Approve
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setAction({ row: r, type: 'reject' })}>
                      <XCircle className="h-4 w-4" /> Reject
                    </Button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={action !== null} onClose={() => setAction(null)} title={action?.type === 'approve' ? 'Approve request' : 'Reject request'}>
        <p className="mb-4 text-sm text-muted">
          {action?.type === 'approve'
            ? `"${action?.row.name}" will be created and ${action?.row.requester?.full_name ?? 'the requester'} will become its owner.`
            : `Tell ${action?.row.requester?.full_name ?? 'the requester'} why "${action?.row.name}" was rejected.`}
        </p>
        {error && (
          <div className="mb-4">
            <Notice kind="error">{error}</Notice>
          </div>
        )}
        <TextAreaField label={action?.type === 'approve' ? 'Note (optional)' : 'Reason'} value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setAction(null)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy || (action?.type === 'reject' && !note.trim())}>
            {busy ? 'Saving...' : action?.type === 'approve' ? 'Approve and create' : 'Reject'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}

/* ----------------------------- Workspaces ----------------------------- */

type WsRow = {
  id: string
  name: string
  type: 'personal' | 'team'
  status: 'active' | 'suspended'
  base_currency: string
  created_at: string
  owner: { full_name: string | null; email: string } | null
  members: { count: number }[]
}

export function MasterWorkspaces() {
  const [rows, setRows] = useState<WsRow[] | null>(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'team' | 'personal' | 'suspended'>('all')
  const [error, setError] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [createForm, setCreateForm] = useState({ name: '', owner: '', currency: 'USD' })
  const [deleteRow, setDeleteRow] = useState<WsRow | null>(null)
  const [confirmName, setConfirmName] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('workspaces')
      .select('id, name, type, status, base_currency, created_at, owner:profiles!workspaces_owner_id_fkey(full_name, email), members:workspace_members(count)')
      .order('created_at', { ascending: false })
    if (err) setError(err.message)
    setRows((data ?? []) as unknown as WsRow[])
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (rows ?? []).filter((r) => {
      if (filter === 'team' && r.type !== 'team') return false
      if (filter === 'personal' && r.type !== 'personal') return false
      if (filter === 'suspended' && r.status !== 'suspended') return false
      return !q || r.name.toLowerCase().includes(q) || r.owner?.email.toLowerCase().includes(q)
    })
  }, [rows, query, filter])

  const setStatus = async (id: string, status: 'active' | 'suspended') => {
    setError(null)
    const { error: err } = await supabase.rpc('admin_set_workspace_status', { p_workspace: id, p_status: status })
    if (err) setError(err.message)
    load()
  }

  const create = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.rpc('admin_create_workspace', { p_name: createForm.name, p_owner_email: createForm.owner, p_currency: createForm.currency })
    setBusy(false)
    if (err) return setError(err.message)
    setCreateOpen(false)
    setCreateForm({ name: '', owner: '', currency: 'USD' })
    load()
  }

  const remove = async () => {
    if (!deleteRow) return
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.rpc('admin_delete_workspace', { p_workspace: deleteRow.id, p_confirm_name: confirmName })
    setBusy(false)
    if (err) return setError(err.message)
    setDeleteRow(null)
    setConfirmName('')
    load()
  }

  return (
    <div>
      <PageTitle
        title="Workspaces"
        text="Every workspace on the platform."
        action={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New workspace
          </Button>
        }
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchBox value={query} onChange={setQuery} placeholder="Search by name or owner email" />
        <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="h-10 rounded-xl border border-line bg-surface px-3 text-sm text-ink">
          <option value="all">All</option>
          <option value="team">Team</option>
          <option value="personal">Personal</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>
      {error && !createOpen && !deleteRow && (
        <div className="mb-4">
          <Notice kind="error">{error}</Notice>
        </div>
      )}
      {!rows ? (
        <LoadingBlock />
      ) : visible.length === 0 ? (
        <EmptyState icon={<Building2 className="h-5 w-5" />} title="No workspaces found" />
      ) : (
        <Card className="divide-y divide-line">
          {visible.map((w) => (
            <div key={w.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-ink">{w.name}</p>
                  <Badge tone={w.type === 'team' ? 'brand' : 'neutral'}>{w.type}</Badge>
                  {w.status === 'suspended' && <Badge tone="danger">suspended</Badge>}
                </div>
                <p className="mt-1 text-xs text-muted">
                  Owner: {w.owner?.full_name} ({w.owner?.email}) · {w.members?.[0]?.count ?? 0} members · {w.base_currency} · {formatDate(w.created_at)}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                {w.status === 'active' ? (
                  <Button size="sm" variant="secondary" onClick={() => setStatus(w.id, 'suspended')}>
                    Suspend
                  </Button>
                ) : (
                  <Button size="sm" onClick={() => setStatus(w.id, 'active')}>
                    Reactivate
                  </Button>
                )}
                {w.type === 'team' && (
                  <Button size="sm" variant="ghost" className="!text-danger-500" onClick={() => setDeleteRow(w)}>
                    Delete
                  </Button>
                )}
              </div>
            </div>
          ))}
        </Card>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create team workspace">
        <form onSubmit={create} className="space-y-4">
          {error && <Notice kind="error">{error}</Notice>}
          <Field label="Workspace name" name="m-ws-name" value={createForm.name} onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))} required minLength={2} maxLength={80} />
          <Field label="Owner email (must already have an account)" name="m-ws-owner" type="email" value={createForm.owner} onChange={(e) => setCreateForm((f) => ({ ...f, owner: e.target.value }))} required />
          <SelectField label="Base currency" value={createForm.currency} onChange={(e) => setCreateForm((f) => ({ ...f, currency: e.target.value }))}>
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </SelectField>
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Creating...' : 'Create workspace'}
          </Button>
        </form>
      </Modal>

      <Modal open={deleteRow !== null} onClose={() => setDeleteRow(null)} title="Delete workspace">
        <div className="space-y-4">
          <div className="flex gap-3 rounded-xl border border-danger-500/30 bg-danger-500/10 p-3 text-sm text-danger-500">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>This permanently deletes "{deleteRow?.name}" and all of its data for every member. This cannot be undone.</p>
          </div>
          {error && <Notice kind="error">{error}</Notice>}
          <Field label={`Type "${deleteRow?.name}" to confirm`} name="confirm-name" value={confirmName} onChange={(e) => setConfirmName(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteRow(null)}>
              Cancel
            </Button>
            <Button onClick={remove} disabled={busy || confirmName !== deleteRow?.name} className="!bg-danger-500 hover:!bg-danger-500/90">
              Delete forever
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

/* -------------------------------- Users ------------------------------- */

type Lockout = { email: string; failed_count: number; locked_until: string | null; permanently_locked: boolean }

export function MasterUsers() {
  const { user } = useAuth()
  const [rows, setRows] = useState<Profile[] | null>(null)
  const [locks, setLocks] = useState<Record<string, Lockout>>({})
  const [admins, setAdmins] = useState<Set<string>>(new Set())
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [p, l, a] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('auth_lockouts').select('email, failed_count, locked_until, permanently_locked'),
      supabase.from('platform_admins').select('user_id'),
    ])
    if (p.error) setError(p.error.message)
    setRows((p.data ?? []) as Profile[])
    setLocks(Object.fromEntries(((l.data ?? []) as Lockout[]).map((x) => [x.email, x])))
    setAdmins(new Set(((a.data ?? []) as { user_id: string }[]).map((x) => x.user_id)))
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  const setStatus = async (id: string, status: 'active' | 'suspended') => {
    setError(null)
    const { error: err } = await supabase.rpc('admin_set_user_status', { p_user: id, p_status: status })
    if (err) setError(err.message)
    load()
  }

  const visible = (rows ?? []).filter((r) => {
    const q = query.trim().toLowerCase()
    return !q || r.email.toLowerCase().includes(q) || (r.full_name ?? '').toLowerCase().includes(q)
  })

  return (
    <div>
      <PageTitle title="Users" text="Everyone with a Webnox Vault account." />
      <div className="mb-4">
        <SearchBox value={query} onChange={setQuery} placeholder="Search by name or email" />
      </div>
      {error && (
        <div className="mb-4">
          <Notice kind="error">{error}</Notice>
        </div>
      )}
      {!rows ? (
        <LoadingBlock />
      ) : visible.length === 0 ? (
        <EmptyState icon={<Users className="h-5 w-5" />} title="No users found" />
      ) : (
        <Card className="divide-y divide-line">
          {visible.map((u) => {
            const lock = locks[u.email.toLowerCase()]
            const isMe = u.id === user?.id
            return (
              <div key={u.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={u.full_name ?? u.email} url={u.avatar_url} size="h-10 w-10" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-semibold text-ink">{u.full_name ?? 'No name'}</p>
                      {admins.has(u.id) && <Badge tone="danger">Master Admin</Badge>}
                      {u.status === 'locked' && <Badge tone="danger">Locked</Badge>}
                      {u.status === 'suspended' && <Badge tone="warning">Suspended</Badge>}
                      {u.status === 'active' && lock && lock.failed_count > 0 && <Badge tone="warning">{lock.failed_count} failed logins</Badge>}
                    </div>
                    <p className="truncate text-xs text-muted">
                      {u.email}
                      {u.phone && ` · ${u.phone}`} · joined {formatDate(u.created_at)}
                    </p>
                  </div>
                </div>
                {!isMe && (
                  <div className="flex shrink-0 gap-2">
                    {u.status !== 'active' || (lock && lock.failed_count > 0) ? (
                      <Button size="sm" onClick={() => setStatus(u.id, 'active')}>
                        {u.status === 'active' ? 'Reset attempts' : 'Reactivate'}
                      </Button>
                    ) : null}
                    {u.status === 'active' && (
                      <Button size="sm" variant="secondary" onClick={() => setStatus(u.id, 'suspended')}>
                        Suspend
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </Card>
      )}
    </div>
  )
}

/* ----------------------------- Permissions ---------------------------- */

type Perm = { key: string; label: string; category: string; sort: number }
const EDITABLE: Exclude<Role, 'owner'>[] = ['admin', 'finance_manager', 'member', 'viewer']

export function MasterPermissions() {
  const [perms, setPerms] = useState<Perm[] | null>(null)
  const [granted, setGranted] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [p, rp] = await Promise.all([supabase.from('permissions').select('*').order('sort'), supabase.from('role_permissions').select('role, permission_key')])
    if (p.error) setError(p.error.message)
    setPerms((p.data ?? []) as Perm[])
    setGranted(new Set(((rp.data ?? []) as { role: string; permission_key: string }[]).map((x) => `${x.role}:${x.permission_key}`)))
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  const toggle = async (role: string, key: string) => {
    const id = `${role}:${key}`
    setSaving(id)
    setError(null)
    const { error: err } = granted.has(id)
      ? await supabase.from('role_permissions').delete().eq('role', role).eq('permission_key', key)
      : await supabase.from('role_permissions').insert({ role, permission_key: key })
    setSaving(null)
    if (err) return setError(err.message)
    setGranted((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div>
      <PageTitle title="Role permissions" text="What each role can do in every workspace. Owners always have every permission." />
      {error && (
        <div className="mb-4">
          <Notice kind="error">{error}</Notice>
        </div>
      )}
      {!perms ? (
        <LoadingBlock />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-line text-left">
                <th className="p-4 font-semibold text-ink">Permission</th>
                <th className="p-4 text-center font-semibold text-ink">{ROLE_LABELS.owner}</th>
                {EDITABLE.map((r) => (
                  <th key={r} className="p-4 text-center font-semibold text-ink">
                    {ROLE_LABELS[r]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {perms.map((p, i) => (
                <tr key={p.key} className="border-b border-line last:border-0">
                  <td className="p-4">
                    {(i === 0 || perms[i - 1].category !== p.category) && <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">{p.category}</p>}
                    <p className="text-ink">{p.label}</p>
                  </td>
                  <td className="p-4 text-center">
                    <input type="checkbox" checked disabled aria-label={`Owner: ${p.label}`} className="h-4 w-4 accent-brand-600" />
                  </td>
                  {EDITABLE.map((r) => (
                    <td key={r} className="p-4 text-center">
                      <input
                        type="checkbox"
                        checked={granted.has(`${r}:${p.key}`)}
                        disabled={saving === `${r}:${p.key}`}
                        onChange={() => toggle(r, p.key)}
                        aria-label={`${ROLE_LABELS[r]}: ${p.label}`}
                        className="h-4 w-4 cursor-pointer accent-brand-600"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  )
}

/* ------------------------------ Audit logs ---------------------------- */

type AuditRow = {
  id: number
  action: string
  target_type: string | null
  target_id: string | null
  details: Record<string, unknown>
  created_at: string
  actor: { full_name: string | null; email: string } | null
  workspace: { name: string } | null
}

export function MasterAuditLogs() {
  const [rows, setRows] = useState<AuditRow[] | null>(null)
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    supabase
      .from('audit_logs')
      .select('id, action, target_type, target_id, details, created_at, actor:profiles!audit_logs_actor_id_fkey(full_name, email), workspace:workspaces(name)')
      .order('created_at', { ascending: false })
      .limit(200)
      .then(({ data, error: err }) => {
        if (err) setError(err.message)
        setRows((data ?? []) as unknown as AuditRow[])
      })
  }, [])

  const visible = (rows ?? []).filter((r) => {
    const q = query.trim().toLowerCase()
    return !q || r.action.includes(q) || (r.actor?.email ?? '').toLowerCase().includes(q) || (r.workspace?.name ?? '').toLowerCase().includes(q)
  })

  return (
    <div>
      <PageTitle title="Audit logs" text="The latest 200 important actions on the platform." />
      <div className="mb-4">
        <SearchBox value={query} onChange={setQuery} placeholder="Filter by action, email or workspace" />
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {!rows ? (
        <LoadingBlock />
      ) : visible.length === 0 ? (
        <EmptyState icon={<ScrollText className="h-5 w-5" />} title="No activity yet" />
      ) : (
        <Card className="divide-y divide-line">
          {visible.map((r) => (
            <div key={r.id} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-mono text-sm text-ink">{r.action}</p>
                <p className="truncate text-xs text-muted">
                  {r.actor?.email ?? 'System'}
                  {r.workspace?.name && ` · ${r.workspace.name}`}
                  {Object.keys(r.details ?? {}).length > 0 && ` · ${JSON.stringify(r.details)}`}
                </p>
              </div>
              <p className="shrink-0 text-xs text-muted">{formatDate(r.created_at, true)}</p>
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}
