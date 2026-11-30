import { motion } from 'framer-motion'
import { ArrowDownRight, ArrowUpRight, Mic, Sparkles } from 'lucide-react'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts'

// Illustration data for the marketing preview only. Not real user data.
const trend = [
  { m: 'Jun', v: 3200 },
  { m: 'Jul', v: 3650 },
  { m: 'Aug', v: 3480 },
  { m: 'Sep', v: 4120 },
  { m: 'Oct', v: 4560 },
  { m: 'Nov', v: 5240 },
]

const currencies = [
  { code: 'USD', amount: '1,240.00', flag: '🇺🇸' },
  { code: 'TRY', amount: '18,560.00', flag: '🇹🇷' },
  { code: 'PKR', amount: '245,000', flag: '🇵🇰' },
  { code: 'USDT', amount: '820.50', flag: '₮' },
]

const transactions = [
  { name: 'Hourly job, 9h', meta: 'Income · TRY', amount: '+1,620 ₺', positive: true },
  { name: 'Groceries', meta: 'Food · PKR', amount: '-4,250 ₨', positive: false },
  { name: 'Savings goal', meta: 'Transfer · EUR', amount: '50 €', positive: true },
]

export function DashboardPreview() {
  return (
    <div className="relative">
      <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-brand-200/50 via-transparent to-accent-400/20 blur-2xl dark:from-brand-700/30" />

      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-3xl border border-line bg-surface p-4 shadow-2xl shadow-brand-900/10 sm:p-5"
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-muted">Net worth · USD</p>
            <p className="mt-1 font-display text-2xl font-bold text-ink sm:text-3xl">$12,480.36</p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-accent-500/10 px-2.5 py-1 text-xs font-semibold text-accent-600 dark:text-accent-400">
            <ArrowUpRight className="h-3.5 w-3.5" /> 14.8%
          </span>
        </div>

        <div className="mt-3 h-28 sm:h-32">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trend} margin={{ top: 6, right: 4, left: 4, bottom: 0 }}>
              <defs>
                <linearGradient id="wv-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="m" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <Tooltip
                cursor={false}
                contentStyle={{ background: 'var(--wv-surface)', border: '1px solid var(--wv-line)', borderRadius: 12, fontSize: 12 }}
                formatter={(value) => [`$${Number(value).toLocaleString()}`, 'Net worth']}
              />
              <Area type="monotone" dataKey="v" stroke="#4f46e5" strokeWidth={2.5} fill="url(#wv-area)" animationDuration={1400} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {currencies.map((c, i) => (
            <motion.div
              key={c.code}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 + i * 0.08 }}
              className="rounded-2xl border border-line bg-surface-2 p-3"
            >
              <p className="text-xs text-muted">
                <span className="mr-1">{c.flag}</span>
                {c.code}
              </p>
              <p className="mt-1 text-sm font-semibold text-ink">{c.amount}</p>
            </motion.div>
          ))}
        </div>

        <div className="mt-3 space-y-1.5">
          {transactions.map((t, i) => (
            <motion.div
              key={t.name}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.7 + i * 0.1 }}
              className="flex items-center justify-between rounded-xl px-2 py-2"
            >
              <div className="flex items-center gap-3">
                <span
                  className={`grid h-8 w-8 place-items-center rounded-lg ${
                    t.positive ? 'bg-accent-500/10 text-accent-600' : 'bg-danger-500/10 text-danger-500'
                  }`}
                >
                  {t.positive ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
                </span>
                <div>
                  <p className="text-sm font-medium text-ink">{t.name}</p>
                  <p className="text-xs text-muted">{t.meta}</p>
                </div>
              </div>
              <p className={`text-sm font-semibold ${t.positive ? 'text-accent-600 dark:text-accent-400' : 'text-ink'}`}>{t.amount}</p>
            </motion.div>
          ))}
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: [0, -6, 0] }}
        transition={{ opacity: { delay: 1.1 }, y: { delay: 1.1, duration: 4, repeat: Infinity, ease: 'easeInOut' } }}
        className="absolute -bottom-14 -left-3 hidden max-w-[250px] rounded-2xl border border-line bg-surface p-3 shadow-xl sm:block lg:-left-10"
      >
        <div className="flex items-center gap-2 text-xs font-semibold text-brand-600 dark:text-brand-400">
          <Sparkles className="h-3.5 w-3.5" /> Vault AI
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-muted">"I worked from 7 to 5 with a 1 hour break at 180 lira."</p>
        <p className="mt-2 text-xs font-semibold text-ink">9 paid hours · 1,620 TRY. Confirm?</p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 1.3 }}
        className="absolute -right-3 -top-4 hidden h-12 w-12 place-items-center rounded-2xl bg-brand-600 text-white shadow-lg shadow-brand-600/30 sm:grid"
      >
        <Mic className="h-5 w-5" />
      </motion.div>
    </div>
  )
}
