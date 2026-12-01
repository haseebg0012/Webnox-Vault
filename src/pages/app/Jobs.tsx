import { Briefcase, Check, Clock, Pencil, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Badge, Card, EmptyState, LoadingBlock, Modal, PageTitle, SelectField, TextAreaField } from '../../components/ui/kit'
import { Field, Notice } from '../auth/AuthShell'
import { useWorkspaceLists } from '../../lib/finance'
import { COLORS, CURRENCY_CODES, formatMoney, parseAmount } from '../../lib/money'
import { formatDay, localToday } from '../../lib/reminders'
import { supabase } from '../../lib/supabase'
import { errorMessage } from '../../lib/types'
import { useWorkspace } from '../../lib/workspace'

type Job = {
  id: string
  name: string
  employer: string | null
  hourly_rate: number
  currency: string
  account_id: string | null
  color: string
  notes: string | null
  is_active: boolean
}

type Shift = {
  id: string
  job_id: string
  worked_on: string
  start_time: string | null
  end_time: string | null
  break_minutes: number
  minutes: number
  hourly_rate: number
  earned: number
  note: string | null
  transaction_id: string | null
}

const fmtHours = (m: number) => {
  const h = Math.floor(m / 60)
  const r = m % 60
  return h && r ? `${h}h ${r}m` : h ? `${h}h` : `${r}m`
}

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : '')

const blankJob = (currency: string) => ({ id: null as string | null, name: '', employer: '', rate: '', currency, account: '', color: COLORS[0], notes: '', active: true })
const blankShift = (job: string) => ({ id: null as string | null, job, date: localToday(), mode: 'times' as 'times' | 'hours', start: '09:00', end: '17:00', brk: '0', hours: '', mins: '', rate: '', note: '' })

export default function Jobs() {
  const { current, can } = useWorkspace()
  const ws = current!.workspace
  const canManage = can('jobs.manage')
  const canPay = canManage && can('transactions.add')
  const { accounts } = useWorkspaceLists(ws.id)
  const [jobs, setJobs] = useState<Job[] | null>(null)
  const [shifts, setShifts] = useState<Shift[]>([])
  const [error, setError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [jobFilter, setJobFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'unpaid' | 'paid'>('all')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [jobOpen, setJobOpen] = useState(false)
  const [jobForm, setJobForm] = useState(blankJob(ws.base_currency))
  const [shiftOpen, setShiftOpen] = useState(false)
  const [shiftForm, setShiftForm] = useState(blankShift(''))
  const [payOpen, setPayOpen] = useState(false)
  const [payForm, setPayForm] = useState({ account: '', date: localToday() })
  const [removing, setRemoving] = useState<Shift | null>(null)

  const load = useCallback(async () => {
    const [j, s] = await Promise.all([
      supabase.from('jobs').select('*').eq('workspace_id', ws.id).order('is_active', { ascending: false }).order('created_at'),
      supabase.from('shifts').select('*').eq('workspace_id', ws.id).order('worked_on', { ascending: false }).order('created_at', { ascending: false }).limit(300),
    ])
    if (j.error) return setError(j.error.message)
    if (s.error) return setError(s.error.message)
    setJobs((j.data ?? []) as Job[])
    setShifts((s.data ?? []) as Shift[])
    setSelected(new Set())
  }, [ws.id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  const jobById = useMemo(() => new Map((jobs ?? []).map((j) => [j.id, j])), [jobs])
  const monthPrefix = localToday().slice(0, 7)

  // Totals per currency: this month, and everything not yet paid
  const totals = useMemo(() => {
    const map = new Map<string, { month: number; minutes: number; unpaid: number }>()
    for (const s of shifts) {
      const cur = jobById.get(s.job_id)?.currency
      if (!cur) continue
      const t = map.get(cur) ?? { month: 0, minutes: 0, unpaid: 0 }
      if (s.worked_on.startsWith(monthPrefix)) {
        t.month += Number(s.earned)
        t.minutes += s.minutes
      }
      if (!s.transaction_id) t.unpaid += Number(s.earned)
      map.set(cur, t)
    }
    return [...map.entries()]
  }, [shifts, jobById, monthPrefix])

  const visible = shifts.filter((s) => (jobFilter === 'all' || s.job_id === jobFilter) && (statusFilter === 'all' || (statusFilter === 'paid') === (s.transaction_id !== null)))

  const selectedShifts = shifts.filter((s) => selected.has(s.id))
  const selectedJobs = new Set(selectedShifts.map((s) => s.job_id))
  const selectedJob = selectedJobs.size === 1 ? jobById.get([...selectedJobs][0]) : undefined
  const selectedTotal = selectedShifts.reduce((n, s) => n + Number(s.earned), 0)

  // ---- jobs
  const openJob = (j?: Job) => {
    setFormError(null)
    setJobForm(j ? { id: j.id, name: j.name, employer: j.employer ?? '', rate: String(j.hourly_rate), currency: j.currency, account: j.account_id ?? '', color: j.color, notes: j.notes ?? '', active: j.is_active } : blankJob(ws.base_currency))
    setJobOpen(true)
  }

  const saveJob = async (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (!jobForm.name.trim()) return setFormError('Give the job a name')
    const r = parseAmount(jobForm.rate, jobForm.currency)
    if (r.error) return setFormError(`Hourly rate: ${r.error}`)
    const row = { name: jobForm.name.trim(), employer: jobForm.employer.trim() || null, hourly_rate: r.value, currency: jobForm.currency, account_id: jobForm.account || null, color: jobForm.color, notes: jobForm.notes.trim() || null, is_active: jobForm.active }
    setBusy(true)
    const { error: err } = jobForm.id ? await supabase.from('jobs').update(row).eq('id', jobForm.id) : await supabase.from('jobs').insert({ ...row, workspace_id: ws.id })
    setBusy(false)
    if (err) return setFormError(errorMessage(err))
    setJobOpen(false)
    load()
  }

  // ---- shifts
  const openShift = (s?: Shift) => {
    setFormError(null)
    if (s) {
      const hasTimes = s.start_time !== null && s.end_time !== null
      setShiftForm({ id: s.id, job: s.job_id, date: s.worked_on, mode: hasTimes ? 'times' : 'hours', start: hhmm(s.start_time) || '09:00', end: hhmm(s.end_time) || '17:00', brk: String(s.break_minutes), hours: String(Math.floor(s.minutes / 60)), mins: String(s.minutes % 60), rate: Number(s.hourly_rate) === Number(jobById.get(s.job_id)?.hourly_rate) ? '' : String(s.hourly_rate), note: s.note ?? '' })
    } else {
      const first = jobFilter !== 'all' ? jobFilter : ((jobs ?? []).find((j) => j.is_active)?.id ?? '')
      setShiftForm(blankShift(first))
    }
    setShiftOpen(true)
  }

  const shiftJob = jobById.get(shiftForm.job)

  // Display only estimate. The database does the real calculation.
  const preview = useMemo(() => {
    if (!shiftJob) return null
    let minutes = 0
    if (shiftForm.mode === 'times') {
      if (!shiftForm.start || !shiftForm.end) return null
      const [sh, sm] = shiftForm.start.split(':').map(Number)
      const [eh, em] = shiftForm.end.split(':').map(Number)
      let span = eh * 60 + em - (sh * 60 + sm)
      if (span <= 0) span += 1440
      minutes = span - (Number(shiftForm.brk) || 0)
    } else {
      minutes = (Number(shiftForm.hours) || 0) * 60 + (Number(shiftForm.mins) || 0)
    }
    if (minutes <= 0) return null
    const rate = shiftForm.rate.trim() ? Number(shiftForm.rate) : Number(shiftJob.hourly_rate)
    if (!Number.isFinite(rate) || rate <= 0) return null
    return { minutes, earned: (minutes * rate) / 60 }
  }, [shiftForm, shiftJob])

  const saveShift = async (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (!shiftForm.job) return setFormError('Choose a job')
    if (!shiftForm.date) return setFormError('Choose the date you worked')
    let rate: string | null = null
    if (shiftForm.rate.trim()) {
      const r = parseAmount(shiftForm.rate, shiftJob?.currency ?? ws.base_currency)
      if (r.error) return setFormError(`Rate: ${r.error}`)
      rate = r.value
    }
    const times = shiftForm.mode === 'times'
    if (!times && !preview) return setFormError('Enter the hours worked')
    const row = {
      worked_on: shiftForm.date,
      start_time: times ? shiftForm.start : null,
      end_time: times ? shiftForm.end : null,
      break_minutes: times ? Number(shiftForm.brk) || 0 : 0,
      minutes: times ? null : preview?.minutes ?? null,
      hourly_rate: rate,
      note: shiftForm.note.trim() || null,
    }
    setBusy(true)
    const { error: err } = shiftForm.id ? await supabase.from('shifts').update(row).eq('id', shiftForm.id) : await supabase.from('shifts').insert({ ...row, workspace_id: ws.id, job_id: shiftForm.job })
    setBusy(false)
    if (err) return setFormError(errorMessage(err))
    setShiftOpen(false)
    load()
  }

  const deleteShift = async () => {
    if (!removing) return
    setBusy(true)
    const { error: err } = await supabase.from('shifts').delete().eq('id', removing.id)
    setBusy(false)
    if (err) setError(err.message)
    setRemoving(null)
    load()
  }

  // ---- paying
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const openPay = () => {
    if (!selectedJob) return
    setFormError(null)
    const fit = accounts.filter((a) => !a.is_archived && a.currency === selectedJob.currency)
    setPayForm({ account: fit.find((a) => a.id === selectedJob.account_id)?.id ?? fit[0]?.id ?? '', date: localToday() })
    setPayOpen(true)
  }

  const pay = async (e: FormEvent) => {
    e.preventDefault()
    if (!selectedJob) return
    setFormError(null)
    if (!payForm.account) return setFormError(`Create an account in ${selectedJob.currency} first`)
    setBusy(true)
    const { error: err } = await supabase.rpc('pay_shifts', { p_job: selectedJob.id, p_shift_ids: [...selected], p_account: payForm.account, p_paid_on: payForm.date })
    setBusy(false)
    if (err) return setFormError(err.message)
    setPayOpen(false)
    load()
  }

  const payAccounts = selectedJob ? accounts.filter((a) => !a.is_archived && a.currency === selectedJob.currency) : []
  const activeJobs = (jobs ?? []).filter((j) => j.is_active)

  return (
    <div>
      <PageTitle
        title="Jobs and earnings"
        text="Log your hours, see what you have earned, and mark shifts as paid when the money arrives."
        action={
          canManage && (
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => openJob()}>
                <Plus className="h-4 w-4" /> New job
              </Button>
              {activeJobs.length > 0 && (
                <Button onClick={() => openShift()}>
                  <Plus className="h-4 w-4" /> Add shift
                </Button>
              )}
            </div>
          )
        }
      />
      {error && (
        <div className="mb-4">
          <Notice kind="error">{error}</Notice>
        </div>
      )}

      {!jobs ? (
        <LoadingBlock />
      ) : jobs.length === 0 ? (
        <EmptyState icon={<Briefcase className="h-5 w-5" />} title="No jobs yet" text="Add a job with its hourly rate, then log shifts as you work them. Earnings are worked out for you." action={canManage && <Button onClick={() => openJob()}>Add your first job</Button>} />
      ) : (
        <>
          {totals.length > 0 && (
            <div className="mb-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {totals.map(([cur, t]) => (
                <Card key={cur} className="p-5">
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-muted">Earned this month</p>
                    <Badge>{cur}</Badge>
                  </div>
                  <p className="mt-2 font-display text-2xl font-bold text-ink">{formatMoney(t.month, cur)}</p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-muted">
                    <Clock className="h-3.5 w-3.5" /> {fmtHours(t.minutes)} worked
                  </p>
                  <p className="mt-3 border-t border-line pt-3 text-xs text-muted">
                    Waiting to be paid: <span className="font-semibold text-ink">{formatMoney(t.unpaid, cur)}</span>
                  </p>
                </Card>
              ))}
            </div>
          )}

          <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {jobs.map((j) => (
              <Card key={j.id} className={`flex items-center gap-3 p-4 ${j.is_active ? '' : 'opacity-60'}`}>
                <span className="h-10 w-1.5 rounded-full" style={{ background: j.color }} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">{j.name}</p>
                  <p className="truncate text-xs text-muted">
                    {formatMoney(j.hourly_rate, j.currency)} per hour{j.employer ? ` · ${j.employer}` : ''}
                    {!j.is_active && ' · Inactive'}
                  </p>
                </div>
                {canManage && (
                  <button type="button" onClick={() => openJob(j)} aria-label={`Edit ${j.name}`} className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink">
                    <Pencil className="h-4 w-4" />
                  </button>
                )}
              </Card>
            ))}
          </div>

          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-ink">Shifts</h2>
              <div className="flex gap-2">
                <select value={jobFilter} onChange={(e) => setJobFilter(e.target.value)} aria-label="Filter by job" className="h-9 rounded-lg border border-line bg-surface px-2 text-sm text-ink">
                  <option value="all">All jobs</option>
                  {jobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.name}
                    </option>
                  ))}
                </select>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} aria-label="Filter by status" className="h-9 rounded-lg border border-line bg-surface px-2 text-sm text-ink">
                  <option value="all">All</option>
                  <option value="unpaid">Unpaid</option>
                  <option value="paid">Paid</option>
                </select>
              </div>
            </div>

            {canPay && selected.size > 0 && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 dark:border-brand-800 dark:bg-brand-900/20">
                <p className="text-sm text-ink">
                  {selected.size} {selected.size === 1 ? 'shift' : 'shifts'} selected
                  {selectedJob && <span className="font-semibold"> · {formatMoney(selectedTotal, selectedJob.currency)}</span>}
                  {!selectedJob && <span className="text-muted"> · select shifts from one job at a time</span>}
                </p>
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                    Clear
                  </Button>
                  <Button size="sm" disabled={!selectedJob} onClick={openPay}>
                    <Check className="h-3.5 w-3.5" /> Mark as paid
                  </Button>
                </div>
              </div>
            )}

            {visible.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-sm text-muted">{shifts.length === 0 ? 'No shifts logged yet. Add your first shift to see your earnings.' : 'No shifts match these filters.'}</p>
            ) : (
              <Card className="divide-y divide-line">
                {visible.map((s) => {
                  const j = jobById.get(s.job_id)
                  const paid = s.transaction_id !== null
                  return (
                    <div key={s.id} className="flex items-center gap-3 px-4 py-3">
                      {canPay ? <input type="checkbox" disabled={paid} checked={selected.has(s.id)} onChange={() => toggle(s.id)} aria-label={`Select shift on ${formatDay(s.worked_on)}`} className="h-4 w-4 shrink-0 accent-brand-600 disabled:opacity-30" /> : null}
                      <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: j?.color ?? '#64748b' }} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">
                          {formatDay(s.worked_on)} · {j?.name ?? 'Job'}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {s.start_time && s.end_time ? `${hhmm(s.start_time)} to ${hhmm(s.end_time)}` : 'Hours entered'} · {fmtHours(s.minutes)}
                          {s.break_minutes > 0 && ` · ${s.break_minutes}m break`}
                          {j && Number(s.hourly_rate) !== Number(j.hourly_rate) && ` · ${formatMoney(s.hourly_rate, j.currency)}/h`}
                          {s.note && ` · ${s.note}`}
                        </p>
                      </div>
                      {paid ? <Badge tone="success">Paid</Badge> : <Badge tone="warning">Unpaid</Badge>}
                      <p className="w-28 whitespace-nowrap text-right text-sm font-semibold text-ink">{j ? formatMoney(s.earned, j.currency) : s.earned}</p>
                      {canManage && !paid && (
                        <div className="flex items-center">
                          <button type="button" onClick={() => openShift(s)} aria-label="Edit shift" className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink">
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button type="button" onClick={() => setRemoving(s)} aria-label="Delete shift" className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-danger-500/10 hover:text-danger-500">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </Card>
            )}
          </section>
        </>
      )}

      <Modal open={jobOpen} onClose={() => setJobOpen(false)} title={jobForm.id ? 'Edit job' : 'New job'}>
        <form onSubmit={saveJob} className="space-y-4" noValidate>
          {formError && <Notice kind="error">{formError}</Notice>}
          <Field label="Job name" name="job-name" value={jobForm.name} onChange={(e) => setJobForm((f) => ({ ...f, name: e.target.value }))} maxLength={60} placeholder="Delivery rider" />
          <Field label="Employer (optional)" name="job-employer" value={jobForm.employer} onChange={(e) => setJobForm((f) => ({ ...f, employer: e.target.value }))} maxLength={80} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Hourly rate" name="job-rate" inputMode="decimal" value={jobForm.rate} onChange={(e) => setJobForm((f) => ({ ...f, rate: e.target.value }))} placeholder="180" />
            <SelectField label="Currency" value={jobForm.currency} onChange={(e) => setJobForm((f) => ({ ...f, currency: e.target.value }))} disabled={jobForm.id !== null && shifts.some((s) => s.job_id === jobForm.id)}>
              {CURRENCY_CODES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </SelectField>
          </div>
          <SelectField label="Usually paid into (optional)" value={jobForm.account} onChange={(e) => setJobForm((f) => ({ ...f, account: e.target.value }))}>
            <option value="">No default</option>
            {accounts
              .filter((a) => !a.is_archived && a.currency === jobForm.currency)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </SelectField>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((c) => (
              <button key={c} type="button" aria-label={`Color ${c}`} onClick={() => setJobForm((f) => ({ ...f, color: c }))} className={`h-7 w-7 rounded-full ${jobForm.color === c ? 'ring-2 ring-brand-500 ring-offset-2 ring-offset-surface' : ''}`} style={{ background: c }} />
            ))}
          </div>
          <TextAreaField label="Notes (optional)" value={jobForm.notes} onChange={(e) => setJobForm((f) => ({ ...f, notes: e.target.value }))} maxLength={500} />
          {jobForm.id && (
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={jobForm.active} onChange={(e) => setJobForm((f) => ({ ...f, active: e.target.checked }))} className="h-4 w-4 accent-brand-600" />
              This job is still active
            </label>
          )}
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Saving...' : jobForm.id ? 'Save changes' : 'Create job'}
          </Button>
        </form>
      </Modal>

      <Modal open={shiftOpen} onClose={() => setShiftOpen(false)} title={shiftForm.id ? 'Edit shift' : 'Add a shift'}>
        <form onSubmit={saveShift} className="space-y-4" noValidate>
          {formError && <Notice kind="error">{formError}</Notice>}
          <SelectField label="Job" value={shiftForm.job} disabled={shiftForm.id !== null} onChange={(e) => setShiftForm((f) => ({ ...f, job: e.target.value }))}>
            {(shiftForm.id ? (jobs ?? []) : activeJobs).map((j) => (
              <option key={j.id} value={j.id}>
                {j.name} ({formatMoney(j.hourly_rate, j.currency)}/h)
              </option>
            ))}
          </SelectField>
          <Field label="Date worked" name="shift-date" type="date" value={shiftForm.date} onChange={(e) => setShiftForm((f) => ({ ...f, date: e.target.value }))} />
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1 text-sm font-medium">
            {(['times', 'hours'] as const).map((m) => (
              <button key={m} type="button" onClick={() => setShiftForm((f) => ({ ...f, mode: m }))} className={`rounded-lg py-2 ${shiftForm.mode === m ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}>
                {m === 'times' ? 'Start and end time' : 'Total hours'}
              </button>
            ))}
          </div>
          {shiftForm.mode === 'times' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Start" name="shift-start" type="time" value={shiftForm.start} onChange={(e) => setShiftForm((f) => ({ ...f, start: e.target.value }))} />
                <Field label="End" name="shift-end" type="time" value={shiftForm.end} onChange={(e) => setShiftForm((f) => ({ ...f, end: e.target.value }))} />
              </div>
              <Field label="Break (minutes)" name="shift-break" type="number" min={0} max={720} value={shiftForm.brk} onChange={(e) => setShiftForm((f) => ({ ...f, brk: e.target.value }))} />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Hours" name="shift-hours" type="number" min={0} max={24} value={shiftForm.hours} onChange={(e) => setShiftForm((f) => ({ ...f, hours: e.target.value }))} placeholder="9" />
              <Field label="Minutes" name="shift-mins" type="number" min={0} max={59} value={shiftForm.mins} onChange={(e) => setShiftForm((f) => ({ ...f, mins: e.target.value }))} placeholder="0" />
            </div>
          )}
          <Field label={`Different rate for this shift (optional)`} name="shift-rate" inputMode="decimal" value={shiftForm.rate} onChange={(e) => setShiftForm((f) => ({ ...f, rate: e.target.value }))} placeholder={shiftJob ? String(shiftJob.hourly_rate) : ''} />
          <Field label="Note (optional)" name="shift-note" value={shiftForm.note} onChange={(e) => setShiftForm((f) => ({ ...f, note: e.target.value }))} maxLength={200} />
          {preview && shiftJob && (
            <p className="rounded-xl bg-surface-2 px-4 py-3 text-sm text-ink">
              {fmtHours(preview.minutes)} · about <span className="font-semibold">{formatMoney(preview.earned, shiftJob.currency)}</span>
            </p>
          )}
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Saving...' : shiftForm.id ? 'Save changes' : 'Add shift'}
          </Button>
        </form>
      </Modal>

      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Mark shifts as paid">
        <form onSubmit={pay} className="space-y-4" noValidate>
          {formError && <Notice kind="error">{formError}</Notice>}
          {selectedJob && (
            <p className="rounded-xl bg-surface-2 px-4 py-3 text-sm text-ink">
              {selected.size} {selected.size === 1 ? 'shift' : 'shifts'} from {selectedJob.name} · <span className="font-semibold">{formatMoney(selectedTotal, selectedJob.currency)}</span>
              <span className="mt-1 block text-xs text-muted">This adds one income transaction to the account you choose.</span>
            </p>
          )}
          <SelectField label={`Money arrived in${selectedJob ? ` (${selectedJob.currency} accounts)` : ''}`} value={payForm.account} onChange={(e) => setPayForm((f) => ({ ...f, account: e.target.value }))}>
            {payAccounts.length === 0 && <option value="">No account in this currency</option>}
            {payAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </SelectField>
          <Field label="Date received" name="pay-date" type="date" value={payForm.date} onChange={(e) => setPayForm((f) => ({ ...f, date: e.target.value }))} />
          <Button type="submit" disabled={busy || payAccounts.length === 0} className="w-full">
            {busy ? 'Saving...' : 'Confirm payment'}
          </Button>
        </form>
      </Modal>

      <Modal open={removing !== null} onClose={() => setRemoving(null)} title="Delete this shift?">
        <p className="text-sm text-muted">
          {removing && `${formatDay(removing.worked_on)} · ${fmtHours(removing.minutes)}`} will be removed.
        </p>
        <div className="mt-5 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => setRemoving(null)}>
            Keep it
          </Button>
          <Button className="flex-1 !bg-danger-500 hover:!bg-danger-500/90" disabled={busy} onClick={deleteShift}>
            {busy ? 'Deleting...' : 'Delete'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}
