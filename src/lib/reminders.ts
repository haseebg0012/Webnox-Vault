import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

export type Reminder = {
  id: string
  workspace_id: string
  title: string
  amount: number | null
  currency: string
  due_date: string
  repeat_every: 'none' | 'weekly' | 'monthly' | 'yearly'
  remind_days_before: number
  card_id: string | null
  notes: string | null
  status: 'active' | 'done' | 'archived'
  last_paid_on: string | null
}

export type ReminderState = 'overdue' | 'today' | 'soon' | 'upcoming'

/** Today as YYYY-MM-DD in the visitor's own time zone. */
export function localToday() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function dayNumber(value: string) {
  const [y, m, d] = value.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / 86400000)
}

/** Whole days from today to the due date. Negative means overdue. */
export function daysUntil(due: string) {
  return dayNumber(due) - dayNumber(localToday())
}

/** Formats a date only value without any time zone shift. */
export function formatDay(value: string) {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { dateStyle: 'medium' })
}

export function reminderState(r: Pick<Reminder, 'due_date' | 'remind_days_before'>): ReminderState {
  const days = daysUntil(r.due_date)
  if (days < 0) return 'overdue'
  if (days === 0) return 'today'
  if (days <= r.remind_days_before) return 'soon'
  return 'upcoming'
}

export function dueLabel(due: string) {
  const days = daysUntil(due)
  if (days < 0) return days === -1 ? 'Overdue by 1 day' : `Overdue by ${-days} days`
  if (days === 0) return 'Due today'
  if (days === 1) return 'Due tomorrow'
  return `Due in ${days} days`
}

export const REPEAT_LABELS: Record<Reminder['repeat_every'], string> = {
  none: 'Does not repeat',
  weekly: 'Every week',
  monthly: 'Every month',
  yearly: 'Every year',
}

/** Active reminders for a workspace, soonest first. Pass enabled=false when the person cannot view them. */
export function useReminders(workspaceId: string, enabled = true) {
  const [reminders, setReminders] = useState<Reminder[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!enabled) return setReminders([])
    const { data, error: err } = await supabase
      .from('payment_reminders')
      .select('*')
      .eq('workspace_id', workspaceId)
      .neq('status', 'archived')
      .order('due_date')
    if (err) return setError(err.message)
    setReminders((data ?? []) as Reminder[])
  }, [workspaceId, enabled])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload()
  }, [reload])

  return { reminders, error, reload }
}

/** Reminders that need attention now: overdue, due today, or inside their reminder window. */
export function needsAttention(reminders: Reminder[] | null) {
  return (reminders ?? []).filter((r) => r.status === 'active' && reminderState(r) !== 'upcoming')
}
