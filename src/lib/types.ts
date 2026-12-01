export type Role = 'owner' | 'admin' | 'finance_manager' | 'member' | 'viewer'

export type Workspace = {
  id: string
  name: string
  description: string | null
  logo_url: string | null
  type: 'personal' | 'team'
  status: 'active' | 'suspended'
  base_currency: string
  timezone: string
  date_format: string
  number_format: string
  owner_id: string
  created_at: string
}

export type Profile = {
  id: string
  email: string
  full_name: string | null
  phone: string | null
  date_of_birth: string | null
  avatar_url: string | null
  status: 'active' | 'locked' | 'suspended'
  created_at: string
}

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Owner',
  admin: 'Admin',
  finance_manager: 'Finance Manager',
  member: 'Member',
  viewer: 'Viewer',
}

export const ASSIGNABLE_ROLES: Exclude<Role, 'owner'>[] = ['admin', 'finance_manager', 'member', 'viewer']

export const CURRENCIES = [
  { code: 'PKR', name: 'Pakistani Rupee' },
  { code: 'TRY', name: 'Turkish Lira' },
  { code: 'USD', name: 'US Dollar' },
  { code: 'EUR', name: 'Euro' },
  { code: 'GBP', name: 'British Pound' },
  { code: 'USDT', name: 'Tether' },
]

export function formatDate(value: string | null | undefined, withTime = false) {
  if (!value) return ''
  const d = new Date(value)
  return d.toLocaleString(undefined, withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' })
}

export function errorMessage(err: unknown) {
  if (err && typeof err === 'object' && 'message' in err) return String((err as { message: string }).message)
  return 'Something went wrong. Please try again.'
}
