import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { BRAND_ASSETS } from '../styles/theme';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <div className="min-h-screen bg-canvas text-ink lg:grid lg:grid-cols-12">
      {/* Form Column */}
      <div className="flex min-h-screen flex-col justify-between px-6 py-8 sm:px-10 lg:col-span-6 lg:px-14 xl:px-20">
        <div className="flex items-center justify-between gap-4">
          <Link to="/" className="inline-flex items-center" aria-label="PRIVATECHAT home">
            <Logo />
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
          </div>
        </div>

        <main className="mx-auto my-12 w-full max-w-md">
          <Link
            to="/"
            className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-ink transition-colors"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.8} />
            <span>Back to home</span>
          </Link>

          <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">
            {title}
          </h1>
          <p className="mt-2.5 text-[15px] leading-relaxed text-muted">{subtitle}</p>

          <div className="mt-8">{children}</div>

          <div className="mt-7 border-t border-line pt-6 text-sm text-muted">{footer}</div>
        </main>

        <div className="text-xs text-muted">
          Your Identity. Your Privacy. Your Conversations.
        </div>
      </div>

      {/* Editorial Architectural Visual Column */}
      <aside className="relative hidden overflow-hidden bg-surface lg:col-span-6 lg:flex lg:flex-col lg:justify-end">
        <img
          src={BRAND_ASSETS.vaultEditorial}
          alt="Smoked indigo glass panels framed with brushed champagne brass"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#101426]/95 via-[#101426]/45 to-[#101426]/20"
        />
        <div className="relative z-10 p-12 xl:p-16">
          <blockquote className="max-w-lg space-y-4">
            <p className="font-display text-2xl font-medium leading-snug tracking-tight text-[#F5F5FA]">
              Private communication should feel calm, deliberate, and completely under your own roof.
            </p>
            <footer className="flex items-center gap-2 text-xs tracking-wide text-[#A8AEC4]">
              <span>End-to-end architecture</span>
              <span aria-hidden="true">·</span>
              <span>Handle-first identity</span>
            </footer>
          </blockquote>
        </div>
      </aside>
    </div>
  );
}
