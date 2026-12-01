import { Camera, KeyRound, Mail, Palette, UserRound } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '../../components/ui/Button'
import { Avatar, Card, PageTitle } from '../../components/ui/kit'
import { Field, Notice, PasswordStrength, passwordIssues } from '../auth/AuthShell'
import { supabase } from '../../lib/supabase'
import { useTheme, type ThemeMode } from '../../lib/theme'
import { useWorkspace } from '../../lib/workspace'

type Msg = { kind: 'error' | 'success'; text: string } | null

function Section({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <Card className="p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">{icon}</span>
        <div>
          <h2 className="font-semibold text-ink">{title}</h2>
          <p className="text-sm text-muted">{text}</p>
        </div>
      </div>
      {children}
    </Card>
  )
}

export default function Profile() {
  const { profile, refreshProfile } = useWorkspace()
  const { mode, setMode } = useTheme()
  const today = new Date().toISOString().slice(0, 10)

  const [info, setInfo] = useState({
    full_name: profile?.full_name ?? '',
    phone: profile?.phone ?? '',
    date_of_birth: profile?.date_of_birth ?? '',
  })
  const [infoMsg, setInfoMsg] = useState<Msg>(null)
  const [savingInfo, setSavingInfo] = useState(false)
  const [uploading, setUploading] = useState(false)

  const [newEmail, setNewEmail] = useState('')
  const [emailMsg, setEmailMsg] = useState<Msg>(null)

  const [pw, setPw] = useState({ password: '', confirm: '' })
  const [pwMsg, setPwMsg] = useState<Msg>(null)
  const [savingPw, setSavingPw] = useState(false)

  if (!profile) return null

  const saveInfo = async (e: FormEvent) => {
    e.preventDefault()
    setInfoMsg(null)
    if (info.full_name.trim().length < 2) return setInfoMsg({ kind: 'error', text: 'Please enter your full name.' })
    if (info.phone && !/^\+?[0-9 ()-]{6,20}$/.test(info.phone.trim())) return setInfoMsg({ kind: 'error', text: 'Phone number can only have digits, spaces and +.' })
    if (info.date_of_birth && (info.date_of_birth > today || info.date_of_birth < '1900-01-01')) return setInfoMsg({ kind: 'error', text: 'Please enter a real date of birth.' })
    setSavingInfo(true)
    const { error } = await supabase
      .from('profiles')
      .update({ full_name: info.full_name.trim(), phone: info.phone.trim() || null, date_of_birth: info.date_of_birth || null })
      .eq('id', profile.id)
    setSavingInfo(false)
    if (error) return setInfoMsg({ kind: 'error', text: error.message })
    setInfoMsg({ kind: 'success', text: 'Profile saved.' })
    refreshProfile()
  }

  const uploadAvatar = async (file: File) => {
    setInfoMsg(null)
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return setInfoMsg({ kind: 'error', text: 'Please use a PNG, JPG or WEBP image.' })
    if (file.size > 2 * 1024 * 1024) return setInfoMsg({ kind: 'error', text: 'Image must be smaller than 2 MB.' })
    setUploading(true)
    const ext = file.type.split('/')[1]
    const path = `${profile.id}/avatar-${Date.now()}.${ext}`
    const { error: upErr } = await supabase.storage.from('avatars').upload(path, file, { contentType: file.type })
    if (upErr) {
      setUploading(false)
      return setInfoMsg({ kind: 'error', text: upErr.message })
    }
    const { data } = supabase.storage.from('avatars').getPublicUrl(path)
    const { error } = await supabase.from('profiles').update({ avatar_url: data.publicUrl }).eq('id', profile.id)
    setUploading(false)
    if (error) return setInfoMsg({ kind: 'error', text: error.message })
    setInfoMsg({ kind: 'success', text: 'Photo updated.' })
    refreshProfile()
  }

  const changeEmail = async (e: FormEvent) => {
    e.preventDefault()
    setEmailMsg(null)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim())) return setEmailMsg({ kind: 'error', text: 'Please enter a valid email address.' })
    const { error } = await supabase.auth.updateUser({ email: newEmail.trim() }, { emailRedirectTo: `${window.location.origin}/app/profile` })
    if (error) return setEmailMsg({ kind: 'error', text: error.message })
    setEmailMsg({ kind: 'success', text: 'Check both your old and new inbox and confirm the change.' })
    setNewEmail('')
  }

  const changePassword = async (e: FormEvent) => {
    e.preventDefault()
    setPwMsg(null)
    const issues = passwordIssues(pw.password)
    if (issues.length) return setPwMsg({ kind: 'error', text: `Password needs ${issues.join(', ')}.` })
    if (pw.password !== pw.confirm) return setPwMsg({ kind: 'error', text: 'Passwords do not match.' })
    setSavingPw(true)
    const { error } = await supabase.auth.updateUser({ password: pw.password })
    setSavingPw(false)
    if (error) return setPwMsg({ kind: 'error', text: error.message })
    setPw({ password: '', confirm: '' })
    setPwMsg({ kind: 'success', text: 'Password changed.' })
  }

  return (
    <div>
      <PageTitle title="My profile" text="Your personal details are private and only shared with members of your workspaces." />

      <div className="grid gap-6 lg:grid-cols-2">
        <Section icon={<UserRound className="h-4 w-4" />} title="Personal details" text="Name, photo, phone and date of birth.">
          <form onSubmit={saveInfo} className="space-y-4" noValidate>
            {infoMsg && <Notice kind={infoMsg.kind}>{infoMsg.text}</Notice>}
            <div className="flex items-center gap-4">
              <Avatar name={profile.full_name ?? profile.email} url={profile.avatar_url} size="h-16 w-16" />
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line px-4 py-2 text-sm font-medium text-ink hover:border-brand-300">
                <Camera className="h-4 w-4" /> {uploading ? 'Uploading...' : 'Change photo'}
                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={uploading} onChange={(e) => e.target.files?.[0] && uploadAvatar(e.target.files[0])} />
              </label>
            </div>
            <Field label="Full name" name="full_name" value={info.full_name} onChange={(e) => setInfo((f) => ({ ...f, full_name: e.target.value }))} maxLength={100} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Phone" name="phone" type="tel" value={info.phone} onChange={(e) => setInfo((f) => ({ ...f, phone: e.target.value }))} placeholder="+90 555 123 4567" />
              <Field label="Date of birth" name="dob" type="date" max={today} value={info.date_of_birth} onChange={(e) => setInfo((f) => ({ ...f, date_of_birth: e.target.value }))} />
            </div>
            <div className="flex justify-end">
              <Button type="submit" disabled={savingInfo}>
                {savingInfo ? 'Saving...' : 'Save details'}
              </Button>
            </div>
          </form>
        </Section>

        <div className="space-y-6">
          <Section icon={<Mail className="h-4 w-4" />} title="Email" text={`Current: ${profile.email}`}>
            <form onSubmit={changeEmail} className="space-y-4" noValidate>
              {emailMsg && <Notice kind={emailMsg.kind}>{emailMsg.text}</Notice>}
              <Field label="New email" name="new-email" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="new@example.com" />
              <div className="flex justify-end">
                <Button type="submit" variant="secondary">
                  Change email
                </Button>
              </div>
            </form>
          </Section>

          <Section icon={<KeyRound className="h-4 w-4" />} title="Password" text="Use at least 8 characters with a mix of letters, numbers and symbols.">
            <form onSubmit={changePassword} className="space-y-4" noValidate>
              {pwMsg && <Notice kind={pwMsg.kind}>{pwMsg.text}</Notice>}
              <div>
                <Field label="New password" name="new-password" type="password" autoComplete="new-password" value={pw.password} onChange={(e) => setPw((p) => ({ ...p, password: e.target.value }))} />
                <PasswordStrength password={pw.password} />
              </div>
              <Field label="Confirm password" name="confirm-password" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))} />
              <div className="flex justify-end">
                <Button type="submit" variant="secondary" disabled={savingPw}>
                  {savingPw ? 'Saving...' : 'Change password'}
                </Button>
              </div>
            </form>
          </Section>

          <Section icon={<Palette className="h-4 w-4" />} title="Appearance" text="Choose how Webnox Vault looks on this device.">
            <div className="grid grid-cols-3 gap-2">
              {(['light', 'dark', 'system'] as ThemeMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-medium capitalize transition ${
                    mode === m ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300' : 'border-line text-muted hover:text-ink'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </Section>
        </div>
      </div>
    </div>
  )
}
