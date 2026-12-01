export type CurrencyCode = 'PKR' | 'TRY' | 'USD' | 'EUR' | 'GBP' | 'USDT' | (string & {})

export const CURRENCY_META: Record<string, { symbol: string; decimals: number; name: string; flag: string }> = {
  PKR: { symbol: 'Rs', decimals: 2, name: 'Pakistani Rupee', flag: '🇵🇰' },
  TRY: { symbol: '₺', decimals: 2, name: 'Turkish Lira', flag: '🇹🇷' },
  USD: { symbol: '$', decimals: 2, name: 'US Dollar', flag: '🇺🇸' },
  EUR: { symbol: '€', decimals: 2, name: 'Euro', flag: '🇪🇺' },
  GBP: { symbol: '£', decimals: 2, name: 'British Pound', flag: '🇬🇧' },
  USDT: { symbol: '₮', decimals: 6, name: 'Tether', flag: '₮' },
}

export const CURRENCY_CODES = Object.keys(CURRENCY_META)

export function decimalsFor(code: string) {
  return CURRENCY_META[code]?.decimals ?? 2
}

/** Display only. Amounts are calculated in the database, never with JS floats. */
export function formatMoney(value: number | string | null | undefined, currency: string, opts: { sign?: boolean; compact?: boolean } = {}) {
  const n = Number(value ?? 0)
  const meta = CURRENCY_META[currency]
  const maxDigits = currency === 'USDT' ? 4 : (meta?.decimals ?? 2)
  const formatted = new Intl.NumberFormat(undefined, {
    minimumFractionDigits: opts.compact ? 0 : 2,
    maximumFractionDigits: opts.compact ? 1 : maxDigits,
    notation: opts.compact ? 'compact' : 'standard',
  }).format(Math.abs(n))
  const sign = n < 0 ? '-' : opts.sign && n > 0 ? '+' : ''
  return `${sign}${meta?.symbol ?? ''}${meta?.symbol && meta.symbol.length > 1 ? ' ' : ''}${formatted}${meta ? '' : ` ${currency}`}`
}

/**
 * Validates a typed amount and returns it as a clean decimal string
 * (sent to the database as text, so no float rounding happens).
 */
export function parseAmount(input: string, currency: string, { allowZero = false } = {}): { value: string | null; error: string | null } {
  const raw = input.trim().replace(/[\s,]/g, '')
  if (!raw) return { value: null, error: 'Enter an amount' }
  if (!/^\d+(\.\d+)?$/.test(raw)) return { value: null, error: 'Use numbers only, like 1250.50' }
  const [, frac = ''] = raw.split('.')
  const dec = decimalsFor(currency)
  if (frac.length > dec) return { value: null, error: `${currency} allows up to ${dec} decimal places` }
  if (!allowZero && /^0+(\.0+)?$/.test(raw)) return { value: null, error: 'Amount must be more than zero' }
  if (raw.replace('.', '').length > 18) return { value: null, error: 'Amount is too large' }
  return { value: raw, error: null }
}

export const ACCOUNT_TYPES = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank', label: 'Bank account' },
  { value: 'digital_wallet', label: 'Digital wallet' },
  { value: 'crypto_wallet', label: 'Crypto wallet' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
] as const

export const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'online', label: 'Online payment' },
  { value: 'mobile_wallet', label: 'Mobile wallet' },
  { value: 'crypto', label: 'Crypto' },
  { value: 'other', label: 'Other' },
] as const

export const INVESTMENT_TYPES = [
  { value: 'stocks', label: 'Stocks' },
  { value: 'crypto', label: 'Crypto' },
  { value: 'gold', label: 'Gold' },
  { value: 'real_estate', label: 'Real estate' },
  { value: 'business', label: 'Business' },
  { value: 'fund', label: 'Fund' },
  { value: 'bonds', label: 'Bonds' },
  { value: 'other', label: 'Other' },
] as const

export const COLORS = ['#4f46e5', '#10b981', '#f97316', '#ef4444', '#eab308', '#06b6d4', '#ec4899', '#8b5cf6', '#64748b', '#0ea5e9']

export function toLocalInput(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function monthRange(d = new Date()) {
  const from = new Date(d.getFullYear(), d.getMonth(), 1)
  const to = new Date(d.getFullYear(), d.getMonth() + 1, 1)
  return { from: from.toISOString(), to: to.toISOString() }
}
