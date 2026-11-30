import {
  Bell,
  Bot,
  Briefcase,
  CreditCard,
  FileBarChart,
  Globe2,
  LineChart,
  Lock,
  Mic,
  PiggyBank,
  ShieldCheck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

export type Feature = { icon: LucideIcon; title: string; text: string }

export const features: Feature[] = [
  { icon: Globe2, title: 'Multi currency tracking', text: 'Keep PKR, TRY, USD, EUR, GBP and USDT side by side. Every amount stays in its own currency, with a clear total in your base currency.' },
  { icon: Wallet, title: 'Income and expenses', text: 'Record every payment with categories, notes, receipts and accounts. Search, filter and sort your full history in seconds.' },
  { icon: PiggyBank, title: 'Savings goals', text: 'Set a target, add contributions and watch your progress grow until you reach the date you planned for.' },
  { icon: LineChart, title: 'Investment tracking', text: 'Log what you bought, when and for how much. Update values whenever you want and see your profit or loss.' },
  { icon: Bot, title: 'Vault AI assistant', text: 'Type what happened in plain words. Vault AI reads it, fills in the details and asks before it saves anything.' },
  { icon: Mic, title: 'Voice entry', text: 'Tap the mic and say "I worked 8 hours at 180 lira". Vault AI does the math and shows you a preview.' },
  { icon: Briefcase, title: 'Jobs and shifts', text: 'Track hourly jobs, breaks, overtime and night shifts. See expected pay, received pay and what is still owed.' },
  { icon: CreditCard, title: 'Cards and reminders', text: 'Save which bank each card belongs to with only its last 4 digits, and get reminded before bills and dues.' },
  { icon: FileBarChart, title: 'Reports and analytics', text: 'Clear charts for spending, income, savings and net worth. Export to CSV or PDF whenever you need.' },
  { icon: Users, title: 'Workspace collaboration', text: 'Use a personal workspace or invite family and teammates with roles that control exactly what they can see.' },
  { icon: Lock, title: 'Secure cloud sync', text: 'Your data lives in a secure cloud database and syncs across every device you sign in from.' },
  { icon: Bell, title: 'Smart alerts', text: 'Get a heads up when a budget is close to its limit or a payment date is coming up.' },
]

export const steps = [
  { title: 'Create or join a workspace', text: 'Start with your personal workspace, or request a team workspace for your family or business.' },
  { title: 'Add your accounts', text: 'Cash, banks, digital wallets and crypto wallets, each in its own currency.' },
  { title: 'Record by hand or with AI', text: 'Fill a quick form, type a sentence or just speak. You always confirm before it is saved.' },
  { title: 'Watch your money clearly', text: 'Dashboards, budgets and reports show where your money goes and how your net worth grows.' },
]

export const securityPoints = [
  { icon: ShieldCheck, title: 'Account protection', text: 'Verified email, strong passwords, reCAPTCHA and automatic lockout after repeated wrong attempts.' },
  { icon: Lock, title: 'Workspace isolation', text: 'Every workspace is sealed off at the database level. One workspace can never read another one.' },
  { icon: Users, title: 'Permission control', text: 'Owners decide who can view, add, edit or export. Rules are checked on the server, not just in the app.' },
  { icon: CreditCard, title: 'Careful data handling', text: 'We never store full card numbers. Sensitive details are encrypted and every important change is logged.' },
]

export const faqs = [
  { q: 'Who is Webnox Vault for?', a: 'For anyone who earns, spends or saves in more than one currency, people with hourly or shift jobs, and families or small teams who want to manage money together.' },
  { q: 'Can I use more than one currency?', a: 'Yes. You can hold PKR, TRY, USD, EUR, GBP and USDT at the same time. Each balance stays separate, and you can also see one combined total in your chosen base currency.' },
  { q: 'Does Vault AI save things without asking?', a: 'Never. Vault AI shows you a preview of what it understood and only saves after you tap confirm. If something is missing, like the currency, it asks you first.' },
  { q: 'Do you store my full card number?', a: 'No. You only save the card name, the bank and the last 4 digits. That is enough to recognise the card without putting you at risk.' },
  { q: 'Can my family or team use the same account?', a: 'Yes. Create a team workspace, invite members and give each person a role such as Admin, Finance Manager, Member or Viewer.' },
  { q: 'Is there a mobile app?', a: 'Webnox Vault works fully in your phone browser and can be added to your home screen. Every page is designed for mobile, not just shrunk down.' },
]
