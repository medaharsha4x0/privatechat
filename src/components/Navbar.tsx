import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import { NAV_LINKS } from '../data/landingData';
import { MOTION_EASE } from '../styles/theme';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';
import { useAuth } from '../context/AuthContext';

export function Navbar() {
  const { user, loading } = useAuth();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const isHome = location.pathname === '/';

  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 12);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.hash]);

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-colors duration-200 ${
        isScrolled || mobileOpen
          ? 'bg-canvas/90 backdrop-blur-md border-b border-line'
          : 'bg-canvas/70 backdrop-blur-sm border-b border-transparent'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5 sm:px-8">
        <Link
          to="/"
          className="inline-flex items-center rounded-md py-1 whitespace-nowrap shrink-0 focus-visible:outline-offset-4"
          aria-label="PRIVATECHAT home"
        >
          <Logo />
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7"
        >
          {NAV_LINKS.map((item) => {
            const href = isHome ? item.href : `/${item.href}`;
            return (
              <a
                key={item.href}
                href={href}
                className="relative py-1 text-sm font-medium text-muted hover:text-ink transition-colors whitespace-nowrap shrink-0 after:absolute after:bottom-0 after:left-0 after:h-px after:w-0 after:bg-electric after:transition-all after:duration-200 hover:after:w-full"
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-3 shrink-0">
          <ThemeToggle />
          {!loading && user ? (
            <Link
              to="/app"
              className="inline-flex items-center justify-center rounded-lg bg-violet px-4 py-2 text-sm font-medium text-white hover:bg-violet/90 transition-colors whitespace-nowrap shrink-0 shadow-sm"
            >
              Open App
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="px-4 py-2 text-sm font-medium text-ink hover:text-violet dark:hover:text-electric transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center justify-center rounded-lg bg-violet px-4 py-2 text-sm font-medium text-white hover:bg-violet/90 transition-colors whitespace-nowrap shrink-0 shadow-sm"
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        <div className="flex md:hidden items-center gap-2 shrink-0">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-panel"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-card/80 text-ink transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            id="mobile-nav-panel"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: MOTION_EASE }}
            className="md:hidden border-b border-line bg-surface px-5 pb-6 pt-3"
          >
            <nav aria-label="Mobile navigation" className="flex flex-col">
              {NAV_LINKS.map((item) => {
                const href = isHome ? item.href : `/${item.href}`;
                return (
                  <a
                    key={item.href}
                    href={href}
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[44px] items-center border-b border-line/60 text-base font-medium text-ink hover:text-violet dark:hover:text-electric transition-colors"
                  >
                    {item.label}
                  </a>
                );
              })}
              <Link
                to="/app"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center border-b border-line/60 text-base font-medium text-muted hover:text-ink transition-colors"
              >
                App Shell Preview
              </Link>
            </nav>

            <div className="mt-5 flex flex-col gap-3">
              {!loading && user ? (
                <Link
                  to="/app"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-violet px-4 py-2.5 text-sm font-medium text-white hover:bg-violet/90 transition-colors"
                >
                  Open App
                </Link>
              ) : (
                <>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-violet px-4 py-2.5 text-sm font-medium text-white hover:bg-violet/90 transition-colors"
                  >
                    Get Started
                  </Link>
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[44px] w-full items-center justify-center rounded-lg border border-line bg-card px-4 py-2.5 text-sm font-medium text-ink hover:border-violet/60 transition-colors"
                  >
                    Sign In
                  </Link>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
