import { Mail, MapPin, MessageSquare } from 'lucide-react'
import { LinkButton } from '../../components/ui/Button'
import { Reveal } from '../../components/ui/Reveal'
import { features, securityPoints } from '../../content/site'
import { PageHeader } from './PageHeader'

export function FeaturesPage() {
  return (
    <>
      <PageHeader eyebrow="Features" title="Built for real money, in real life" text="Every tool you need to understand, plan and grow your money across currencies, accounts and people." />
      <section className="py-16 sm:py-24">
        <div className="mx-auto grid max-w-7xl gap-4 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-3 lg:px-8">
          {features.map((f, i) => (
            <Reveal key={f.title} delay={(i % 3) * 0.06}>
              <div className="h-full rounded-2xl border border-line bg-surface p-6">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
                  <f.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-5 text-lg font-semibold text-ink">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{f.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>
    </>
  )
}

export function AboutPage() {
  return (
    <>
      <PageHeader eyebrow="About" title="Money is global now. Your tools should be too." />
      <section className="py-16 sm:py-24">
        <div className="mx-auto max-w-3xl space-y-6 px-4 text-lg leading-relaxed text-muted sm:px-6 lg:px-8">
          <Reveal>
            <p>
              Webnox Vault started from a simple problem. Getting paid in one currency, spending in another and saving in a third makes it almost impossible to know how much you really have. Most finance apps assume one country, one bank and one salary.
            </p>
          </Reveal>
          <Reveal delay={0.05}>
            <p>
              We built Webnox Vault for the way people actually live today: hourly shifts, freelance work, family budgets and savings spread across banks, wallets and crypto. Every currency stays exactly as it is, and you can still see the full picture in one number.
            </p>
          </Reveal>
          <Reveal delay={0.1}>
            <p>
              Webnox Vault is part of Webnox Hub, a family of products that share one design and one standard of quality.
            </p>
          </Reveal>
        </div>
      </section>
    </>
  )
}

export function SecurityPage() {
  return (
    <>
      <PageHeader eyebrow="Security" title="Your data stays yours" text="Security is not a feature we added later. It shaped how Webnox Vault was designed from the first line of code." />
      <section className="py-16 sm:py-24">
        <div className="mx-auto grid max-w-5xl gap-4 px-4 sm:grid-cols-2 sm:px-6 lg:px-8">
          {securityPoints.map((p, i) => (
            <Reveal key={p.title} delay={(i % 2) * 0.08}>
              <div className="h-full rounded-2xl border border-line bg-surface p-6">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent-500/10 text-accent-600 dark:text-accent-400">
                  <p.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-5 text-lg font-semibold text-ink">{p.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{p.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>
    </>
  )
}

export function ContactPage() {
  const items = [
    { icon: Mail, title: 'Email', text: 'webnoxhub@gmail.com', href: 'mailto:webnoxhub@gmail.com' },
    { icon: MessageSquare, title: 'Account help', text: 'Locked out or need a workspace reactivated? Email us from your registered address.' },
    { icon: MapPin, title: 'Company', text: 'Webnox Hub' },
  ]
  return (
    <>
      <PageHeader eyebrow="Contact" title="We are here to help" text="Questions, feedback or account issues. Reach the Webnox Vault team any time." />
      <section className="py-16 sm:py-24">
        <div className="mx-auto grid max-w-5xl gap-4 px-4 sm:px-6 md:grid-cols-3 lg:px-8">
          {items.map((item, i) => (
            <Reveal key={item.title} delay={i * 0.06}>
              <div className="h-full rounded-2xl border border-line bg-surface p-6">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
                  <item.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-5 font-semibold text-ink">{item.title}</h3>
                {item.href ? (
                  <a href={item.href} className="mt-2 block text-sm text-brand-600 hover:underline dark:text-brand-400">
                    {item.text}
                  </a>
                ) : (
                  <p className="mt-2 text-sm leading-relaxed text-muted">{item.text}</p>
                )}
              </div>
            </Reveal>
          ))}
        </div>
      </section>
    </>
  )
}

function LegalPage({ title, sections }: { title: string; sections: { h: string; p: string }[] }) {
  return (
    <>
      <PageHeader eyebrow="Legal" title={title} text="Last updated: November 2026" />
      <section className="py-16">
        <div className="mx-auto max-w-3xl space-y-8 px-4 sm:px-6 lg:px-8">
          {sections.map((s) => (
            <div key={s.h}>
              <h2 className="text-xl font-semibold text-ink">{s.h}</h2>
              <p className="mt-2 leading-relaxed text-muted">{s.p}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}

export function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      sections={[
        { h: 'What we collect', p: 'Your account details (name, email, phone, date of birth and avatar if you add them) and the financial records you choose to enter. We do not collect full card numbers.' },
        { h: 'How we use it', p: 'Only to run Webnox Vault for you: showing your balances, reports, reminders and Vault AI answers. We never sell your data.' },
        { h: 'Where it is stored', p: 'In a secure cloud database with access rules that keep every workspace separate. Sensitive fields are encrypted.' },
        { h: 'Your choices', p: 'You can export your data or delete your account at any time from your settings, or by contacting us.' },
      ]}
    />
  )
}

export function TermsPage() {
  return (
    <LegalPage
      title="Terms and Conditions"
      sections={[
        { h: 'Using Webnox Vault', p: 'Webnox Vault is a tool to record and understand your finances. It does not move money, hold funds or give financial advice.' },
        { h: 'Your account', p: 'Keep your password safe. Accounts are locked after repeated wrong sign in attempts and can be reactivated by contacting the Webnox Vault team.' },
        { h: 'Workspaces', p: 'Workspace owners are responsible for who they invite and what permissions they give.' },
        { h: 'Changes', p: 'We may update these terms as the product grows. We will let you know about important changes.' },
      ]}
    />
  )
}

export function NotFoundPage() {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center px-4 py-28 text-center">
      <p className="font-display text-7xl font-extrabold text-brand-100 dark:text-brand-900">404</p>
      <h1 className="mt-4 text-2xl font-bold text-ink">This page is not in the vault</h1>
      <p className="mt-2 text-muted">The link may be broken or the page may have moved.</p>
      <LinkButton to="/" className="mt-8">
        Back to home
      </LinkButton>
    </section>
  )
}
