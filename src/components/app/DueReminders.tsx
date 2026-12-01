import { BellRing } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Card } from '../ui/kit'
import { formatMoney } from '../../lib/money'
import { dueLabel, needsAttention, reminderState, useReminders } from '../../lib/reminders'
import { useWorkspace } from '../../lib/workspace'

/** Dashboard card listing payments that are overdue, due today or coming up soon. */
export function DueReminders() {
  const { current, can } = useWorkspace()
  const { reminders } = useReminders(current!.workspace.id, can('reminders.view'))
  const list = needsAttention(reminders)
  if (list.length === 0) return null
  const shown = list.slice(0, 4)

  return (
    <Card className="mb-6 p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-semibold text-ink">
          <BellRing className="h-4 w-4 text-warning-500" /> Payments to watch
        </h2>
        <Link to="/app/reminders" className="text-sm font-medium text-brand-600 hover:underline dark:text-brand-400">
          {list.length > shown.length ? `See all ${list.length}` : 'Open reminders'}
        </Link>
      </div>
      <ul className="divide-y divide-line">
        {shown.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <p className="truncate text-sm font-medium text-ink">{r.title}</p>
              <Badge tone={reminderState(r) === 'overdue' ? 'danger' : 'warning'}>{dueLabel(r.due_date)}</Badge>
            </div>
            {r.amount !== null && <p className="whitespace-nowrap text-sm font-semibold text-ink">{formatMoney(r.amount, r.currency)}</p>}
          </li>
        ))}
      </ul>
    </Card>
  )
}
