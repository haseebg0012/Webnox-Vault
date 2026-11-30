import { motion } from 'framer-motion'
import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react'
import { useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Logo } from '../../components/brand/Logo'
import { ThemeToggle } from '../../components/ui/ThemeToggle'

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col bg-surface-2">
      <div className="flex items-center justify-between px-4 py-4 sm:px-8">
        <Link to="/">
          <Logo />
        </Link>
        <ThemeToggle />
      </div>
      <div className="flex flex-1 items-center justify-center px-4 pb-16">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-xl shadow-brand-900/5 sm:p-8"
        >
          <h1 className="text-2xl font-bold text-ink">{title}</h1>
          <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
          <div className="mt-7">{children}</div>
          {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
        </motion.div>
      </div>
    </div>
  )
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }

export function Field({ label, error, type = 'text', id, ...props }: FieldProps) {
  const [show, setShow] = useState(false)
  const isPassword = type === 'password'
  const inputId = id ?? props.name
  return (
    <div>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          type={isPassword && show ? 'text' : type}
          className={`h-11 w-full rounded-xl border bg-surface px-3.5 text-sm text-ink outline-none transition placeholder:text-muted/70 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 ${
            error ? 'border-danger-500' : 'border-line'
          } ${isPassword ? 'pr-11' : ''}`}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? 'Hide password' : 'Show password'}
            className="absolute right-1 top-1 grid h-9 w-9 place-items-center rounded-lg text-muted hover:text-ink"
          >
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </div>
      {error && <p className="mt-1.5 text-xs text-danger-500">{error}</p>}
    </div>
  )
}

export function Notice({ kind, children }: { kind: 'error' | 'success'; children: ReactNode }) {
  const isError = kind === 'error'
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm ${
        isError
          ? 'border-danger-500/30 bg-danger-500/10 text-danger-500'
          : 'border-accent-500/30 bg-accent-500/10 text-accent-600 dark:text-accent-400'
      }`}
    >
      {isError ? <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
      <span>{children}</span>
    </div>
  )
}

export function passwordIssues(password: string) {
  const issues: string[] = []
  if (password.length < 8) issues.push('at least 8 characters')
  if (!/[A-Z]/.test(password)) issues.push('one capital letter')
  if (!/[a-z]/.test(password)) issues.push('one small letter')
  if (!/[0-9]/.test(password)) issues.push('one number')
  if (!/[^A-Za-z0-9]/.test(password)) issues.push('one symbol')
  return issues
}

export function PasswordStrength({ password }: { password: string }) {
  if (!password) return null
  const score = 5 - passwordIssues(password).length
  const colors = ['bg-danger-500', 'bg-danger-500', 'bg-warning-500', 'bg-warning-500', 'bg-accent-500', 'bg-accent-500']
  const labels = ['Very weak', 'Very weak', 'Weak', 'Fair', 'Good', 'Strong']
  return (
    <div className="mt-2">
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= score ? colors[score] : 'bg-line'}`} />
        ))}
      </div>
      <p className="mt-1 text-xs text-muted">{labels[score]}</p>
    </div>
  )
}
