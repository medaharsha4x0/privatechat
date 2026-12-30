import { Link } from 'react-router-dom';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';

export function Footer() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-5 space-y-4">
            <Link to="/" className="inline-flex items-center">
              <Logo />
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-muted">
              Your Identity. Your Privacy. Your Conversations. Built for deliberate, end-to-end
              private communication without tracking or noise.
            </p>
            <div className="pt-1">
              <ThemeToggle showLabel />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
            <div className="space-y-3">
              <h3 className="font-display text-sm font-semibold text-ink">Product</h3>
              <ul className="space-y-2.5 text-sm text-muted">
                <li>
                  <a href="/#security" className="hover:text-ink transition-colors">
                    Security
                  </a>
                </li>
                <li>
                  <a href="/#features" className="hover:text-ink transition-colors">
                    Features
                  </a>
                </li>
                <li>
                  <a href="/#how-it-works" className="hover:text-ink transition-colors">
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="/#faq" className="hover:text-ink transition-colors">
                    FAQ
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="font-display text-sm font-semibold text-ink">Account</h3>
              <ul className="space-y-2.5 text-sm text-muted">
                <li>
                  <Link to="/login" className="hover:text-ink transition-colors">
                    Sign In
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="hover:text-ink transition-colors">
                    Create Account
                  </Link>
                </li>
                <li>
                  <Link to="/forgot-password" className="hover:text-ink transition-colors">
                    Reset Password
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="font-display text-sm font-semibold text-ink">Workspace</h3>
              <ul className="space-y-2.5 text-sm text-muted">
                <li>
                  <Link to="/app" className="hover:text-ink transition-colors">
                    App Shell
                  </Link>
                </li>
                <li>
                  <a href="/#security" className="hover:text-ink transition-colors">
                    Privacy Principles
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-line pt-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} PRIVATECHAT. All rights reserved.</p>
          <p>Phase 8 · Settings, privacy controls, and device management</p>
        </div>
      </div>
    </footer>
  );
}
