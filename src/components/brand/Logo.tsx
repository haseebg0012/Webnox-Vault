import { useId } from 'react'

type LogoProps = {
  className?: string
  showText?: boolean
}

export function LogoMark({ className = 'h-9 w-9' }: { className?: string }) {
  const gid = `wv-mark-${useId().replace(/:/g, '')}`
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6366f1" />
          <stop offset="1" stopColor="#4338ca" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill={`url(#${gid})`} />
      <path d="M11 12.5 L20 28.5 L29 12.5" fill="none" stroke="#ffffff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="29" cy="12.5" r="2.6" fill="#34d399" />
    </svg>
  )
}

export function Logo({ className = '', showText = true }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark />
      {showText && (
        <span className="font-display text-lg font-bold tracking-tight text-ink">
          Webnox <span className="text-brand-600 dark:text-brand-400">Vault</span>
        </span>
      )}
    </span>
  )
}
