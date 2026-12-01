import { Lock, ShieldAlert } from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Captcha, captchaEnabled, type CaptchaHandle } from '../../components/ui/Captcha'
import { useAuth } from '../../lib/auth'
import { isSupabaseConfigured, supabase } from '../../lib/supabase'
import { AuthShell, Field, Notice, PasswordStrength, passwordIssues } from './AuthShell'

const SITE_URL = typeof window !== 'undefined' ? window.location.origin : ''
const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())
const phoneOk = (v: string) => /^\+?[0-9 ()-]{6,20}$/.test(v.trim())

function configError() {
  return isSupabaseConfigured ? null : 'Supabase is not connected yet. Add your keys to .env.local and restart the dev server.'
}

type LoginResult =
  | { status: 'ok'; session: { access_token: string; refresh_token: string } }
  | { status: 'invalid'; attemptsLeft: number; final: boolean }
  | { status: 'cooldown'; until: string; final: boolean }
  | { status: 'locked' }
  | { status: 'unconfirmed' }
  | { status: 'captcha_failed' }
  | { status: 'error'; message?: string }

function useCountdown(until: string | null) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!until) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [until])
  if (!until) return 0
  return Math.max(0, Math.ceil((new Date(until).getTime() - now) / 1000))
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/app'
  const { session } = useAuth()

  // Go into the app as soon as the app itself knows about the session.
  // This also sends already signed in visitors straight to the app.
  useEffect(() => {
    if (session) navigate(from, { replace: true })
  }, [session, from, navigate])
  const captcha = useRef<CaptchaHandle>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [token, setToken] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState<{ until: string; final: boolean } | null>(null)
  const [locked, setLocked] = useState(false)
  const [loading, setLoading] = useState(false)
  const secondsLeft = useCountdown(cooldown?.until ?? null)
  const coolingDown = cooldown !== null && secondsLeft > 0

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(configError())
    if (!isSupabaseConfigured || coolingDown) return
    if (!emailOk(email)) return setError('Please enter a valid email address.')
    if (!password) return setError('Please enter your password.')
    if (captchaEnabled && !token) return setError('Please complete the security check.')

    setLoading(true)
    const { data, error: fnError } = await supabase.functions.invoke<LoginResult>('secure-login', {
      body: { email: email.trim(), password, captchaToken: token },
    })
    setLoading(false)
    captcha.current?.reset()

    if (fnError || !data) {
      setError('The sign in service is not reachable right now. Please try again in a moment.')
      return
    }

    switch (data.status) {
      case 'ok': {
        const { error: sessionError } = await supabase.auth.setSession(data.session)
        if (sessionError) return setError('Could not start your session. Please try again.')
        // Navigation happens in the effect above once the auth context has the session.
        return
      }
      case 'invalid':
        setPassword('')
        setError(
          data.final
            ? 'Wrong password. This was your last chance before your account is locked.'
            : data.attemptsLeft === 1
              ? 'Wrong password. One more wrong attempt will temporarily lock sign in.'
              : `Email or password is incorrect. ${data.attemptsLeft} attempts left before a temporary lock.`,
        )
        return
      case 'cooldown':
        setPassword('')
        setError(null)
        setCooldown({ until: data.until, final: data.final })
        return
      case 'locked':
        setLocked(true)
        return
      case 'unconfirmed':
        return setError('Please verify your email first. Check your inbox for the link.')
      case 'captcha_failed':
        return setError('Security check failed. Please complete it again.')
      default:
        return setError(data.message ?? 'Sign in failed. Please try again.')
    }
  }

  if (locked) {
    return (
      <AuthShell title="Account restricted" subtitle="For your safety, this account has been locked.">
        <div className="flex flex-col items-center text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-danger-500/10 text-danger-500">
            <Lock className="h-6 w-6" />
          </span>
          <p className="mt-5 text-sm leading-relaxed text-muted">
            Too many wrong passwords were entered. Your account is now restricted.
          </p>
          <p className="mt-3 font-semibold text-ink">Contact the Webnox Vault Team to reactivate your account.</p>
          <Link to="/contact" className="mt-6 w-full">
            <Button className="w-full">Contact the team</Button>
          </Link>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to open your workspaces."
      footer={
        <>
          New to Webnox Vault?{' '}
          <Link to="/signup" className="font-semibold text-brand-600 hover:underline dark:text-brand-400">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {coolingDown && (
          <div role="alert" className={`flex gap-3 rounded-xl border px-3.5 py-3 text-sm ${cooldown?.final ? 'border-danger-500/40 bg-danger-500/10 text-danger-500' : 'border-warning-500/40 bg-warning-500/10 text-warning-500'}`}>
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">{cooldown?.final ? 'Last warning' : 'Too many wrong attempts'}</p>
              <p className="mt-0.5">
                Sign in is paused. Try again in <span className="font-mono font-semibold">{mmss(secondsLeft)}</span>.
                {cooldown?.final && ' One more wrong password will lock your account.'}
              </p>
            </div>
          </div>
        )}
        {error && <Notice kind="error">{error}</Notice>}
        <Field label="Email" name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password" />
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm font-medium text-brand-600 hover:underline dark:text-brand-400">
            Forgot password?
          </Link>
        </div>
        <Captcha ref={captcha} onToken={setToken} />
        <Button type="submit" disabled={loading || coolingDown} className="w-full">
          {loading ? 'Signing in...' : coolingDown ? `Wait ${mmss(secondsLeft)}` : 'Sign in'}
        </Button>
      </form>
    </AuthShell>
  )
}

export function SignupPage() {
  const captcha = useRef<CaptchaHandle>(null)
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', dob: '', password: '', confirm: '' })
  const [token, setToken] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [loading, setLoading] = useState(false)
  const today = new Date().toISOString().slice(0, 10)

  const set = (key: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(configError())
    if (!isSupabaseConfigured) return
    const next: Record<string, string> = {}
    if (form.fullName.trim().length < 2) next.fullName = 'Please enter your full name.'
    if (!emailOk(form.email)) next.email = 'Please enter a valid email address.'
    if (form.phone && !phoneOk(form.phone)) next.phone = 'Use digits only, for example +90 555 123 4567.'
    if (form.dob && (form.dob > today || form.dob < '1900-01-01')) next.dob = 'Please enter a real date of birth.'
    const issues = passwordIssues(form.password)
    if (issues.length) next.password = `Password needs ${issues.join(', ')}.`
    if (form.confirm !== form.password) next.confirm = 'Passwords do not match.'
    setErrors(next)
    if (Object.keys(next).length) return
    if (captchaEnabled && !token) return setError('Please complete the security check.')

    setLoading(true)
    const { error: err } = await supabase.auth.signUp({
      email: form.email.trim(),
      password: form.password,
      options: {
        data: { full_name: form.fullName.trim(), phone: form.phone.trim(), date_of_birth: form.dob },
        emailRedirectTo: `${SITE_URL}/login`,
        captchaToken: token ?? undefined,
      },
    })
    setLoading(false)
    captcha.current?.reset()
    if (err) return setError(err.message)
    setDone(true)
  }

  if (done) {
    return (
      <AuthShell title="Check your email" subtitle={`We sent a verification link to ${form.email}.`}>
        <Notice kind="success">Open the link in that email to verify your account, then sign in. Your personal workspace will be ready.</Notice>
        <Link to="/login" className="mt-6 block text-center text-sm font-semibold text-brand-600 hover:underline dark:text-brand-400">
          Go to sign in
        </Link>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Your personal workspace is ready the moment you verify your email."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand-600 hover:underline dark:text-brand-400">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <Notice kind="error">{error}</Notice>}
        <Field label="Full name" name="fullName" autoComplete="name" value={form.fullName} onChange={set('fullName')} error={errors.fullName} placeholder="Your name" />
        <Field label="Email" name="email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} placeholder="you@example.com" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone (optional)" name="phone" type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} error={errors.phone} placeholder="+90 555 123 4567" />
          <Field label="Date of birth (optional)" name="dob" type="date" max={today} value={form.dob} onChange={set('dob')} error={errors.dob} />
        </div>
        <div>
          <Field label="Password" name="password" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} placeholder="At least 8 characters" />
          <PasswordStrength password={form.password} />
        </div>
        <Field label="Confirm password" name="confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={errors.confirm} placeholder="Type it again" />
        <Captcha ref={captcha} onToken={setToken} />
        <Button type="submit" disabled={loading} className="w-full">
          {loading ? 'Creating account...' : 'Create account'}
        </Button>
        <p className="text-center text-xs text-muted">
          By continuing you agree to our{' '}
          <Link to="/terms" className="underline">
            Terms
          </Link>{' '}
          and{' '}
          <Link to="/privacy" className="underline">
            Privacy Policy
          </Link>
          .
        </p>
      </form>
    </AuthShell>
  )
}

export function ForgotPasswordPage() {
  const captcha = useRef<CaptchaHandle>(null)
  const [email, setEmail] = useState('')
  const [token, setToken] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(configError())
    if (!isSupabaseConfigured) return
    if (!emailOk(email)) return setError('Please enter a valid email address.')
    if (captchaEnabled && !token) return setError('Please complete the security check.')
    setLoading(true)
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${SITE_URL}/reset-password`,
      captchaToken: token ?? undefined,
    })
    setLoading(false)
    captcha.current?.reset()
    if (err) return setError(err.message)
    setSent(true)
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your email and we will send you a reset link."
      footer={
        <Link to="/login" className="font-semibold text-brand-600 hover:underline dark:text-brand-400">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <Notice kind="success">If an account exists for {email}, a reset link is on its way.</Notice>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {error && <Notice kind="error">{error}</Notice>}
          <Field label="Email" name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          <Captcha ref={captcha} onToken={setToken} />
          <Button type="submit" disabled={loading} className="w-full">
            {loading ? 'Sending...' : 'Send reset link'}
          </Button>
        </form>
      )}
    </AuthShell>
  )
}

export function ResetPasswordPage() {
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const issues = passwordIssues(password)
    if (issues.length) return setError(`Password needs ${issues.join(', ')}.`)
    if (password !== confirm) return setError('Passwords do not match.')
    setLoading(true)
    const { error: err } = await supabase.auth.updateUser({ password })
    setLoading(false)
    if (err) return setError('This reset link has expired. Please request a new one.')
    navigate('/app', { replace: true })
  }

  return (
    <AuthShell title="Choose a new password" subtitle="Make it strong and unique.">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <Notice kind="error">{error}</Notice>}
        <div>
          <Field label="New password" name="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <PasswordStrength password={password} />
        </div>
        <Field label="Confirm password" name="confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        <Button type="submit" disabled={loading} className="w-full">
          {loading ? 'Saving...' : 'Save password'}
        </Button>
      </form>
    </AuthShell>
  )
}
