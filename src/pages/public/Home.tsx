import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Check, ChevronDown, LogIn, Plus } from 'lucide-react'
import { useState } from 'react'
import { LinkButton } from '../../components/ui/Button'
import { Reveal, SectionHeading } from '../../components/ui/Reveal'
import { DashboardPreview } from '../../components/marketing/DashboardPreview'
import { faqs, features, securityPoints, steps } from '../../content/site'

const audience = ['Freelancers paid in different currencies', 'Students and workers living abroad', 'Hourly and shift workers', 'Families sharing a budget', 'Small teams and businesses']

export default function Home() {
  return (
    <>
      <Hero />
      <About />
      <Features />
      <HowItWorks />
      <Security />
      <Faq />
      <Cta />
    </>
  )
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 -z-10 opacity-60 dark:opacity-30"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, var(--wv-line) 1px, transparent 0)',
          backgroundSize: '28px 28px',
          maskImage: 'linear-gradient(to bottom, black, transparent 85%)',
        }}
      />
      <div className="mx-auto grid max-w-7xl items-center gap-14 px-4 pb-20 pt-12 sm:px-6 sm:pt-16 lg:grid-cols-2 lg:gap-10 lg:px-8 lg:pb-28 lg:pt-20">
        <div>
          <motion.span
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 dark:border-brand-800 dark:bg-brand-900/30 dark:text-brand-300"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-accent-500" /> Personal finance, without borders
          </motion.span>
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08, duration: 0.6 }}
            className="mt-5 text-4xl font-extrabold leading-[1.08] text-ink sm:text-5xl lg:text-6xl"
          >
            Your whole financial life,{' '}
            <span className="bg-gradient-to-r from-brand-600 to-brand-400 bg-clip-text text-transparent">in one vault.</span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.16, duration: 0.6 }}
            className="mt-5 max-w-xl text-lg leading-relaxed text-muted"
          >
            Track income, spending, savings and investments across every currency you use. Just tell Vault AI what happened, by typing or speaking, and it takes care of the rest.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.24, duration: 0.6 }}
            className="mt-8 flex flex-col gap-3 sm:flex-row"
          >
            <LinkButton to="/signup" size="lg">
              <Plus className="h-4 w-4" /> Create a workspace
            </LinkButton>
            <LinkButton to="/login" variant="secondary" size="lg">
              <LogIn className="h-4 w-4" /> I already have one
            </LinkButton>
          </motion.div>
          <motion.ul
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
            className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted"
          >
            {['6 currencies', 'AI and voice entry', 'Free to start'].map((item) => (
              <li key={item} className="flex items-center gap-1.5">
                <Check className="h-4 w-4 text-accent-500" /> {item}
              </li>
            ))}
          </motion.ul>
        </div>
        <DashboardPreview />
      </div>
    </section>
  )
}

function About() {
  return (
    <section className="border-y border-line bg-surface-2 py-20 sm:py-24">
      <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
        <Reveal>
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand-600 dark:text-brand-400">About Webnox Vault</p>
          <h2 className="mt-3 text-3xl font-bold text-ink sm:text-4xl">More than an expense tracker.</h2>
          <p className="mt-5 text-lg leading-relaxed text-muted">
            Webnox Vault brings everything about your money into one calm place: what you earn, what you spend, what you save, what you own and what you owe. It was built for people whose money does not live in a single currency or a single bank.
          </p>
          <p className="mt-4 text-lg leading-relaxed text-muted">
            The goal is simple. Know exactly where you stand, every day, without spreadsheets and without doing the math yourself.
          </p>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
            <p className="font-display text-lg font-semibold text-ink">Designed for</p>
            <ul className="mt-5 space-y-4">
              {audience.map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-ink">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

function Features() {
  return (
    <section className="py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading eyebrow="Features" title="Everything your money needs" text="One workspace for every account, every currency and every goal." />
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.slice(0, 9).map((f, i) => (
            <Reveal key={f.title} delay={(i % 3) * 0.06}>
              <div className="group h-full rounded-2xl border border-line bg-surface p-6 transition duration-300 hover:-translate-y-1 hover:border-brand-200 hover:shadow-xl hover:shadow-brand-900/5 dark:hover:border-brand-800">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-600 transition group-hover:bg-brand-600 group-hover:text-white dark:bg-brand-900/40 dark:text-brand-300">
                  <f.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-5 text-lg font-semibold text-ink">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{f.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
        <div className="mt-10 text-center">
          <LinkButton to="/features" variant="secondary">
            See all features <ArrowRight className="h-4 w-4" />
          </LinkButton>
        </div>
      </div>
    </section>
  )
}

function HowItWorks() {
  return (
    <section className="border-y border-line bg-surface-2 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading eyebrow="How it works" title="Up and running in minutes" />
        <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <Reveal key={s.title} delay={i * 0.08}>
              <div className="relative h-full rounded-2xl border border-line bg-surface p-6">
                <span className="font-display text-4xl font-extrabold text-brand-100 dark:text-brand-900">0{i + 1}</span>
                <h3 className="mt-3 text-lg font-semibold text-ink">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{s.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

function Security() {
  return (
    <section className="py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading eyebrow="Security and privacy" title="Built like a vault, because it is one" text="Your financial data is personal. We protect it at every layer." />
        <div className="mt-14 grid gap-4 sm:grid-cols-2">
          {securityPoints.map((p, i) => (
            <Reveal key={p.title} delay={(i % 2) * 0.08}>
              <div className="flex h-full gap-4 rounded-2xl border border-line bg-surface p-6">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent-500/10 text-accent-600 dark:text-accent-400">
                  <p.icon className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-lg font-semibold text-ink">{p.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{p.text}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

function Faq() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <section className="border-t border-line bg-surface-2 py-20 sm:py-28">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <SectionHeading eyebrow="FAQ" title="Questions people ask" />
        <div className="mt-12 space-y-3">
          {faqs.map((f, i) => {
            const isOpen = open === i
            return (
              <div key={f.q} className="overflow-hidden rounded-2xl border border-line bg-surface">
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : i)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left sm:px-6"
                >
                  <span className="font-semibold text-ink">{f.q}</span>
                  <ChevronDown className={`h-5 w-5 shrink-0 text-muted transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} transition={{ duration: 0.25 }}>
                      <p className="px-5 pb-5 text-sm leading-relaxed text-muted sm:px-6">{f.a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function Cta() {
  return (
    <section className="py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl bg-brand-700 px-6 py-14 text-center sm:px-12 sm:py-20">
            <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-brand-500/40 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-accent-500/25 blur-3xl" />
            <h2 className="relative text-3xl font-bold text-white sm:text-4xl">Take control of your money today.</h2>
            <p className="relative mx-auto mt-4 max-w-xl text-lg text-brand-100">Create your free personal workspace in under a minute.</p>
            <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <LinkButton to="/signup" size="lg" className="!bg-white !text-brand-700 hover:!bg-brand-50">
                Get started free <ArrowRight className="h-4 w-4" />
              </LinkButton>
              <LinkButton to="/contact" size="lg" variant="ghost" className="!text-white hover:!bg-white/10">
                Talk to us
              </LinkButton>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
