import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, KeyRound, Lock, Shield, Timer, EyeOff, FolderLock } from 'lucide-react';
import {
  FAQ_ITEMS,
  FEATURES,
  HOW_IT_WORKS_STEPS,
  SECURITY_HIGHLIGHTS,
} from '../data/landingData';
import {
  BRAND_ASSETS,
  FADE_UP_VARIANTS,
  MOTION_EASE,
  STAGGER_CONTAINER,
} from '../styles/theme';
import { Navbar } from '../components/Navbar';
import { ChatPreview } from '../components/ChatPreview';
import { FaqAccordion } from '../components/FaqAccordion';
import { Footer } from '../components/Footer';

const FEATURE_ICONS = {
  encryption: Lock,
  disappearing: Timer,
  verification: Shield,
  handles: EyeOff,
  devices: KeyRound,
  vault: FolderLock,
} as const;

const ACCENT_ICON_STYLES = {
  violet: 'bg-violet/12 text-violet dark:bg-violet/20 dark:text-electric',
  emerald: 'bg-emerald/12 text-emerald dark:bg-emerald/18 dark:text-emerald',
  gold: 'bg-gold/15 text-gold dark:bg-gold/18 dark:text-gold',
} as const;

export function LandingPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <Navbar />

      <main>
        {/* Hero Section */}
        <section className="hero-atmosphere relative overflow-hidden border-b border-line/60">
          <div className="mx-auto max-w-6xl px-5 pb-20 pt-14 sm:px-8 sm:pb-28 sm:pt-20 lg:pt-24">
            <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-12">
              <div className="lg:col-span-6">
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.48, ease: MOTION_EASE }}
                  className="space-y-6"
                >
                  <p className="text-sm font-medium tracking-wide text-muted">
                    Your Identity. Your Privacy. Your Conversations.
                  </p>

                  <h1 className="font-display text-[clamp(2.4rem,4.4vw,3.85rem)] font-bold leading-[1.06] tracking-[-0.025em] text-ink">
                    Your Conversations. Your Control.
                  </h1>

                  <p className="max-w-xl text-base leading-relaxed text-muted sm:text-[17px]">
                    PRIVATECHAT is a private messaging workspace built around device-held keys,
                    handle-first identity, and intentional message retention — designed for people
                    who expect confidentiality without clutter.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <Link
                      to="/register"
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-violet px-6 py-2.5 text-sm font-semibold text-white hover:bg-violet/90 transition-colors whitespace-nowrap shrink-0 shadow-sm"
                    >
                      <span>Get Started</span>
                      <ArrowRight className="h-4 w-4" strokeWidth={2} />
                    </Link>
                    <Link
                      to="/login"
                      className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-line bg-card/80 px-6 py-2.5 text-sm font-semibold text-ink hover:border-violet/60 dark:hover:border-electric/60 transition-colors whitespace-nowrap shrink-0"
                    >
                      Sign In
                    </Link>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-xs text-muted">
                    <span>No phone number required</span>
                    <span aria-hidden="true">·</span>
                    <span>Dark and light themes</span>
                    <span aria-hidden="true">·</span>
                    <Link
                      to="/app"
                      className="underline decoration-line underline-offset-4 hover:text-ink hover:decoration-electric transition-colors"
                    >
                      Preview app shell
                    </Link>
                  </div>
                </motion.div>
              </div>

              <div className="lg:col-span-6">
                <ChatPreview />
              </div>
            </div>
          </div>
        </section>

        {/* Privacy & Security Highlights */}
        <section id="security" className="scroll-mt-20 border-b border-line/60 bg-surface">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
            <div className="grid items-stretch gap-12 lg:grid-cols-12 lg:gap-14">
              <motion.div
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.25 }}
                variants={FADE_UP_VARIANTS}
                className="flex flex-col justify-between gap-8 lg:col-span-5"
              >
                <div className="space-y-4">
                  <p className="text-sm font-medium text-emerald">Privacy and Security</p>
                  <h2 className="font-display text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-[36px]">
                    Designed so nobody stands between you and the recipient
                  </h2>
                  <p className="text-[15px] leading-relaxed text-muted">
                    Every architectural choice limits exposure — from keeping cryptographic keys
                    outside server custody to avoiding phone-book uploads and advertising trackers.
                  </p>
                </div>

                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-line bg-card">
                  <img
                    src={BRAND_ASSETS.vaultEditorial}
                    alt="Layered smoked indigo glass with brushed brass detailing representing quiet security"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#101426]/65 via-transparent to-transparent"
                  />
                  <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-xs text-[#F5F5FA]/90">
                    <span>Zero-knowledge message relay</span>
                    <span className="font-mono text-[11px] text-[#D6AD65]">Client-side keys</span>
                  </div>
                </div>
              </motion.div>

              <motion.div
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.2 }}
                variants={STAGGER_CONTAINER}
                className="flex flex-col justify-center divide-y divide-line border-t border-b border-line lg:col-span-7"
              >
                {SECURITY_HIGHLIGHTS.map((item) => (
                  <motion.div
                    key={item.id}
                    variants={FADE_UP_VARIANTS}
                    className="grid gap-3 py-6 sm:grid-cols-12 sm:items-start sm:gap-6"
                  >
                    <span className="font-mono text-xs font-medium text-gold tabular-nums sm:col-span-1 sm:pt-1">
                      {item.index}
                    </span>
                    <div className="space-y-1.5 sm:col-span-11">
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                        <h3 className="font-display text-lg font-semibold text-ink">
                          {item.title}
                        </h3>
                        <span className="text-xs text-muted whitespace-nowrap shrink-0">
                          {item.detail}
                        </span>
                      </div>
                      <p className="max-w-xl text-[15px] leading-relaxed text-muted">
                        {item.description}
                      </p>
                    </div>
                  </motion.div>
                ))}
              </motion.div>
            </div>
          </div>
        </section>

        {/* Feature Showcase Bento Grid */}
        <section id="features" className="scroll-mt-20 border-b border-line/60">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.25 }}
              variants={FADE_UP_VARIANTS}
              className="max-w-2xl space-y-3"
            >
              <p className="text-sm font-medium text-violet dark:text-electric">Capabilities</p>
              <h2 className="font-display text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-[36px]">
                Quiet tools built for serious privacy
              </h2>
              <p className="text-[15px] leading-relaxed text-muted">
                Every feature serves a single purpose: keeping conversations private, verifiable,
                and free from unnecessary retention.
              </p>
            </motion.div>

            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.15 }}
              variants={STAGGER_CONTAINER}
              className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3"
            >
              {FEATURES.map((feature) => {
                const Icon = FEATURE_ICONS[feature.id as keyof typeof FEATURE_ICONS] ?? Lock;
                return (
                  <motion.article
                    key={feature.id}
                    variants={FADE_UP_VARIANTS}
                    className={`flex flex-col justify-between gap-6 rounded-2xl border border-line bg-card p-6 sm:p-7 transition-colors hover:border-violet/45 dark:hover:border-electric/45 ${
                      feature.span === 'wide' ? 'lg:col-span-2' : 'lg:col-span-1'
                    }`}
                  >
                    <div className="space-y-4">
                      <div
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${ACCENT_ICON_STYLES[feature.accent]}`}
                      >
                        <Icon className="h-5 w-5" strokeWidth={1.75} />
                      </div>
                      <div className="space-y-2">
                        <h3 className="font-display text-xl font-semibold tracking-tight text-ink">
                          {feature.title}
                        </h3>
                        <p className="max-w-xl text-[15px] leading-relaxed text-muted">
                          {feature.description}
                        </p>
                      </div>
                    </div>

                    <div className="border-t border-line/70 pt-4 text-xs text-muted">
                      {feature.specLabel}
                    </div>
                  </motion.article>
                );
              })}
            </motion.div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="scroll-mt-20 border-b border-line/60 bg-surface">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.25 }}
              variants={FADE_UP_VARIANTS}
              className="max-w-2xl space-y-3"
            >
              <p className="text-sm font-medium text-gold">How It Works</p>
              <h2 className="font-display text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-[36px]">
                Three deliberate steps to a private room
              </h2>
            </motion.div>

            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              variants={STAGGER_CONTAINER}
              className="mt-12 grid gap-8 md:grid-cols-3 md:gap-10"
            >
              {HOW_IT_WORKS_STEPS.map((step) => (
                <motion.div
                  key={step.number}
                  variants={FADE_UP_VARIANTS}
                  className="flex flex-col justify-between border-t border-line pt-6"
                >
                  <div className="space-y-3">
                    <span className="font-mono text-sm font-medium text-violet dark:text-electric tabular-nums">
                      {step.number}
                    </span>
                    <h3 className="font-display text-xl font-semibold tracking-tight text-ink">
                      {step.title}
                    </h3>
                    <p className="text-[15px] leading-relaxed text-muted">{step.description}</p>
                  </div>
                  <p className="mt-6 text-xs text-muted">{step.outcome}</p>
                </motion.div>
              ))}
            </motion.div>
          </div>
        </section>

        {/* FAQ Accordion */}
        <section id="faq" className="scroll-mt-20 border-b border-line/60">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
            <div className="grid gap-12 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-4">
                <p className="text-sm font-medium text-violet dark:text-electric">FAQ</p>
                <h2 className="font-display text-3xl font-semibold leading-tight tracking-tight text-ink">
                  Straight answers on privacy and access
                </h2>
                <p className="text-[15px] leading-relaxed text-muted">
                  Clear boundaries on how PRIVATECHAT handles keys, handles, and what ships next.
                </p>
              </div>

              <div className="lg:col-span-8">
                <FaqAccordion items={FAQ_ITEMS} />
              </div>
            </div>
          </div>
        </section>

        {/* Final CTA Section */}
        <section className="hero-atmosphere">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.3 }}
              variants={FADE_UP_VARIANTS}
              className="flex flex-col items-start justify-between gap-8 rounded-2xl border border-line bg-card p-8 sm:p-12 lg:flex-row lg:items-center"
            >
              <div className="max-w-xl space-y-3">
                <h2 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                  Ready to step into calmer, private conversations?
                </h2>
                <p className="text-[15px] leading-relaxed text-muted">
                  Create an account or sign in with Supabase Auth to enter your protected workspace
                  as realtime encrypted messaging arrives next.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Link
                  to="/register"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-violet px-6 py-2.5 text-sm font-semibold text-white hover:bg-violet/90 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Get Started</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={2} />
                </Link>
                <Link
                  to="/app"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-line bg-surface px-5 py-2.5 text-sm font-semibold text-ink hover:border-violet/60 dark:hover:border-electric/60 transition-colors whitespace-nowrap shrink-0"
                >
                  Open App Shell
                </Link>
              </div>
            </motion.div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
