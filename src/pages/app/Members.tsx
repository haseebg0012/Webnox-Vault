import { Check, Copy, Link2, MailPlus, Trash2, UserMinus, Users } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Avatar, Badge, Card, EmptyState, LoadingBlock, Modal, PageTitle, SelectField } from '../../components/ui/kit'
import { Field, Notice } from '../auth/AuthShell'
import { supabase } from '../../lib/supabase'
import { ASSIGNABLE_ROLES, ROLE_LABELS, errorMessage, formatDate, type Role } from '../../lib/types'
import { useWorkspace } from '../../lib/workspace'
import { useAuth } from '../../lib/auth'

type MemberRow = {
  user_id: string
  role: Role
  joined_at: string
  profile: { full_name: string | null; email: string; avatar_url: string | null } | null
}

type InviteRow = { id: string; email: string; role: Role; token: string; expires_at: string }

const inviteLink = (token: string) => `${window.location.origin}/join-workspace?token=${token}`

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setCopied(true)
          setTimeout(() => setCopied(false), 2000)
        } catch {
          setCopied(false)
        }
      }}
    >
      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? 'Copied' : 'Copy link'}
    </Button>
  )
}

export default function Members() {
  const { current, can, refresh } = useWorkspace()
  const { user } = useAuth()
  const navigate = useNavigate()
  const ws = current!.workspace
  const myRole = current!.role
  const [members, setMembers] = useState<MemberRow[] | null>(null)
  const [invites, setInvites] = useState<InviteRow[]>([])
  const [error, setError] = useState<string | null>(null)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [newLink, setNewLink] = useState<string | null>(null)
  const [inviteForm, setInviteForm] = useState({ email: '', role: 'member' as Role })
  const [inviteError, setInviteError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState<MemberRow | null>(null)

  const hasInvitePerm = can('members.invite')
  const canInvite = hasInvitePerm && ws.type === 'team'
  const canManage = can('members.manage')

  const load = useCallback(async () => {
    const [m, i] = await Promise.all([
      supabase.from('workspace_members').select('user_id, role, joined_at, profile:profiles!workspace_members_user_id_fkey(full_name, email, avatar_url)').eq('workspace_id', ws.id).order('joined_at'),
      hasInvitePerm
        ? supabase.from('workspace_invitations').select('id, email, role, token, expires_at').eq('workspace_id', ws.id).eq('status', 'pending').order('created_at', { ascending: false })
        : Promise.resolve({ data: [], error: null }),
    ])
    if (m.error) setError(m.error.message)
    else setMembers((m.data ?? []) as unknown as MemberRow[])
    setInvites(((i.data ?? []) as InviteRow[]).filter((x) => new Date(x.expires_at) > new Date()))
  }, [ws.id, hasInvitePerm])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  const sendInvite = async (e: FormEvent) => {
    e.preventDefault()
    setInviteError(null)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteForm.email.trim())) return setInviteError('Please enter a valid email address.')
    setBusy(true)
    const { data, error: err } = await supabase.rpc('invite_member', { p_workspace: ws.id, p_email: inviteForm.email.trim(), p_role: inviteForm.role })
    setBusy(false)
    if (err) return setInviteError(err.message)
    setNewLink(inviteLink(data as string))
    setInviteForm({ email: '', role: 'member' })
    load()
  }

  const changeRole = async (userId: string, role: Role) => {
    setError(null)
    const { error: err } = await supabase.rpc('update_member_role', { p_workspace: ws.id, p_user: userId, p_role: role })
    if (err) setError(err.message)
    load()
  }

  const remove = async () => {
    if (!confirmRemove) return
    setBusy(true)
    const { error: err } = await supabase.rpc('remove_member', { p_workspace: ws.id, p_user: confirmRemove.user_id })
    setBusy(false)
    const leaving = confirmRemove.user_id === user?.id
    setConfirmRemove(null)
    if (err) return setError(errorMessage(err))
    if (leaving) {
      await refresh()
      navigate('/select-workspace')
      return
    }
    load()
  }

  const revoke = async (id: string) => {
    const { error: err } = await supabase.rpc('revoke_invitation', { p_invitation: id })
    if (err) setError(err.message)
    load()
  }

  const roleOptions = ASSIGNABLE_ROLES.filter((r) => r !== 'admin' || myRole === 'owner')

  return (
    <div>
      <PageTitle
        title="Members"
        text={ws.type === 'personal' ? 'Your personal workspace is private to you.' : `People who can access ${ws.name}.`}
        action={
          canInvite && (
            <Button
              onClick={() => {
                setNewLink(null)
                setInviteError(null)
                setInviteOpen(true)
              }}
            >
              <MailPlus className="h-4 w-4" /> Invite member
            </Button>
          )
        }
      />

      {error && (
        <div className="mb-4">
          <Notice kind="error">{error}</Notice>
        </div>
      )}

      {ws.type === 'personal' && (
        <div className="mb-4">
          <Notice kind="success">Personal workspaces have only you. To share money with family or a team, request a team workspace from the workspace menu.</Notice>
        </div>
      )}

      {!members ? (
        <LoadingBlock />
      ) : members.length === 0 ? (
        <EmptyState icon={<Users className="h-5 w-5" />} title="No members" />
      ) : (
        <Card className="divide-y divide-line">
          {members.map((m) => {
            const isMe = m.user_id === user?.id
            const editable = canManage && !isMe && m.role !== 'owner' && (m.role !== 'admin' || myRole === 'owner')
            return (
              <div key={m.user_id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={m.profile?.full_name ?? m.profile?.email} url={m.profile?.avatar_url} size="h-10 w-10" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">
                      {m.profile?.full_name ?? 'Unknown'} {isMe && <span className="font-normal text-muted">(you)</span>}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {m.profile?.email} · joined {formatDate(m.joined_at)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {editable ? (
                    <select
                      value={m.role}
                      onChange={(e) => changeRole(m.user_id, e.target.value as Role)}
                      aria-label={`Role for ${m.profile?.full_name ?? 'member'}`}
                      className="h-9 rounded-lg border border-line bg-surface px-2.5 text-sm text-ink"
                    >
                      {(roleOptions.includes(m.role as Exclude<Role, 'owner'>) ? roleOptions : [m.role as Exclude<Role, 'owner'>, ...roleOptions]).map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Badge tone={m.role === 'owner' ? 'brand' : 'neutral'}>{ROLE_LABELS[m.role]}</Badge>
                  )}
                  {(editable || (isMe && m.role !== 'owner')) && (
                    <button
                      type="button"
                      onClick={() => setConfirmRemove(m)}
                      aria-label={isMe ? 'Leave workspace' : 'Remove member'}
                      className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-danger-500/10 hover:text-danger-500"
                    >
                      {isMe ? <UserMinus className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </Card>
      )}

      {ws.type === 'team' && invites.length > 0 && (
        <div className="mt-8">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">Pending invitations</h2>
          <Card className="divide-y divide-line">
            {invites.map((inv) => (
              <div key={inv.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{inv.email}</p>
                  <p className="text-xs text-muted">
                    {ROLE_LABELS[inv.role]} · expires {formatDate(inv.expires_at)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <CopyButton text={inviteLink(inv.token)} />
                  <Button variant="ghost" size="sm" onClick={() => revoke(inv.id)}>
                    Revoke
                  </Button>
                </div>
              </div>
            ))}
          </Card>
        </div>
      )}

      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite a member">
        {newLink ? (
          <div className="space-y-4">
            <Notice kind="success">Invitation created. Send this link to the person. It works for 7 days and only for the invited email.</Notice>
            <div className="flex items-center gap-2 rounded-xl border border-line bg-surface-2 p-3">
              <Link2 className="h-4 w-4 shrink-0 text-muted" />
              <p className="truncate text-xs text-ink">{newLink}</p>
            </div>
            <div className="flex gap-2">
              <CopyButton text={newLink} />
              <Button variant="ghost" size="sm" onClick={() => setNewLink(null)}>
                Invite another
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={sendInvite} className="space-y-4" noValidate>
            {inviteError && <Notice kind="error">{inviteError}</Notice>}
            <Field label="Email" name="invite-email" type="email" value={inviteForm.email} onChange={(e) => setInviteForm((f) => ({ ...f, email: e.target.value }))} placeholder="person@example.com" />
            <SelectField label="Role" value={inviteForm.role} onChange={(e) => setInviteForm((f) => ({ ...f, role: e.target.value as Role }))}>
              {roleOptions.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </SelectField>
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? 'Creating...' : 'Create invitation link'}
            </Button>
          </form>
        )}
      </Modal>

      <Modal open={confirmRemove !== null} onClose={() => setConfirmRemove(null)} title={confirmRemove?.user_id === user?.id ? 'Leave workspace?' : 'Remove member?'}>
        <p className="text-sm text-muted">
          {confirmRemove?.user_id === user?.id
            ? `You will lose access to ${ws.name} until someone invites you again.`
            : `${confirmRemove?.profile?.full_name ?? 'This person'} will lose access to ${ws.name} right away.`}
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmRemove(null)}>
            Cancel
          </Button>
          <Button onClick={remove} disabled={busy} className="!bg-danger-500 hover:!bg-danger-500/90">
            {confirmRemove?.user_id === user?.id ? 'Leave' : 'Remove'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}
