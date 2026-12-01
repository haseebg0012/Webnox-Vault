import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

export type Account = {
  id: string
  workspace_id: string
  name: string
  type: string
  currency: string
  opening_balance: number
  institution: string | null
  color: string
  notes: string | null
  is_archived: boolean
  created_at: string
  balance: number
  transaction_count: number
}

export type Category = { id: string; name: string; kind: 'income' | 'expense'; color: string; is_archived: boolean }

export type Transaction = {
  id: string
  type: 'income' | 'expense' | 'transfer'
  account_id: string
  amount: number
  currency: string
  category_id: string | null
  to_account_id: string | null
  to_amount: number | null
  to_currency: string | null
  exchange_rate: number | null
  occurred_at: string
  description: string | null
  notes: string | null
  payment_method: string | null
  deleted_at: string | null
  created_at: string
}

/** Accounts (with ledger balances) and categories for the current workspace. */
export function useWorkspaceLists(workspaceId: string) {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    const [a, b, c] = await Promise.all([
      supabase.from('accounts').select('*').eq('workspace_id', workspaceId).order('is_archived').order('created_at'),
      supabase.from('account_balances').select('account_id, balance, transaction_count').eq('workspace_id', workspaceId),
      supabase.from('transaction_categories').select('id, name, kind, color, is_archived').eq('workspace_id', workspaceId).order('kind').order('name'),
    ])
    if (a.error || c.error) {
      setError((a.error ?? c.error)!.message)
    } else {
      const bal = new Map((b.data ?? []).map((r) => [r.account_id as string, r]))
      setAccounts(
        (a.data ?? []).map((acc) => ({
          ...(acc as Omit<Account, 'balance' | 'transaction_count'>),
          balance: Number(bal.get(acc.id)?.balance ?? acc.opening_balance),
          transaction_count: Number(bal.get(acc.id)?.transaction_count ?? 0),
        })),
      )
      setCategories((c.data ?? []) as Category[])
      setError(null)
    }
    setLoading(false)
  }, [workspaceId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload()
  }, [reload])

  return { accounts, categories, loading, error, reload }
}
