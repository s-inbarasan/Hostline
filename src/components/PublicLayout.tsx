import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { BRAND } from '../config/brand';
import { BrandLogo } from './BrandLogo';
import { ServiceIcon } from './ServiceIcon';
import { ThemeToggle } from './ThemeToggle';

const NAV_LINKS = [
  { to: '/download', label: 'Download' },
  { to: '/docs', label: 'Docs' },
];

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Close drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Lock background scroll & handle Escape while mobile menu overlay is open
  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen]);

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-canvas text-ink">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-line bg-canvas/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 md:h-16 md:gap-8">
          {/* Zone 1: Brand lockup */}
          <Link to="/" onClick={() => setMobileOpen(false)} className="shrink-0">
            <BrandLogo size="md" />
          </Link>

          {/* Zone 2: Minimal nav links */}
          <nav className="hidden items-center gap-7 text-sm font-medium md:flex" aria-label="Primary">
            {NAV_LINKS.map((link) => {
              const active =
                link.to === '/docs'
                  ? pathname.startsWith('/docs')
                  : pathname.startsWith(link.to);
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`whitespace-nowrap shrink-0 border-b pb-0.5 transition-colors ${
                    active
                      ? 'border-accent text-ink'
                      : 'border-transparent text-ink-muted hover:border-line-strong hover:text-ink'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          {/* Zone 3: Theme switcher + primary CTA (mobile menu trigger on narrow screens) */}
          <div className="flex items-center gap-2 shrink-0 sm:gap-2.5">
            <ThemeToggle compact />
            <Link
              to="/download"
              className="hidden items-center gap-2 rounded-md border border-transparent bg-ink px-4 py-2 text-xs font-medium text-canvas transition-all duration-150 hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong whitespace-nowrap shrink-0 md:inline-flex dark:border-line-strong dark:bg-surface-subtle dark:text-ink dark:hover:bg-[#232730]"
            >
              <ServiceIcon name="windows" size={14} />
              <span>Download Setup</span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-line bg-canvas text-ink transition-colors hover:bg-surface active:scale-[0.97] md:hidden"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Overlay (does not shift layout content) */}
      {mobileOpen && (
        <div className="fixed inset-0 top-14 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-black/45 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <nav
            aria-label="Mobile"
            className="relative border-b border-line bg-canvas px-4 py-4 shadow-xl sm:px-6"
          >
            <div className="flex flex-col divide-y divide-line">
              {NAV_LINKS.map((link) => {
                const active =
                  link.to === '/docs'
                    ? pathname.startsWith('/docs')
                    : pathname.startsWith(link.to);
                return (
                  <Link
                    key={link.to}
                    to={link.to}
                    onClick={() => setMobileOpen(false)}
                    className={`flex min-h-[44px] items-center justify-between text-sm font-medium ${
                      active ? 'text-accent' : 'text-ink'
                    }`}
                  >
                    <span>{link.label}</span>
                  </Link>
                );
              })}
              <Link
                to="/html-dev"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center justify-between text-sm font-medium text-ink-muted hover:text-ink"
              >
                <span>Open sample preview</span>
              </Link>
            </div>
            <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-ink-subtle">Appearance</span>
                <ThemeToggle />
              </div>
              <Link
                to="/download"
                onClick={() => setMobileOpen(false)}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-transparent bg-ink px-4 py-2.5 text-sm font-medium text-canvas transition-all duration-150 hover:opacity-90 active:scale-[0.99] dark:border-line-strong dark:bg-surface-subtle dark:text-ink dark:hover:bg-[#232730]"
              >
                <ServiceIcon name="windows" size={15} />
                <span>Download Setup</span>
              </Link>
            </div>
          </nav>
        </div>
      )}

      <main className="flex-1">{children}</main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12 lg:py-14">
          <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-12 lg:gap-10">
            <div className="col-span-2 sm:col-span-3 lg:col-span-4">
              <Link to="/" className="inline-flex transition-opacity hover:opacity-85">
                <BrandLogo size="sm" />
              </Link>
              <p className="mt-3 max-w-xs text-xs leading-relaxed text-ink-muted">
                {BRAND.tagline}
              </p>
              <div className="mt-5">
                <ThemeToggle />
              </div>
            </div>

            <div className="col-span-1 lg:col-span-2">
              <h3 className="font-display text-xs font-semibold text-ink">Product</h3>
              <ul className="mt-3 space-y-2 text-xs text-ink-muted">
                <li><Link to="/" className="inline-flex py-0.5 transition-colors hover:text-ink">Overview</Link></li>
                <li><Link to="/download" className="inline-flex py-0.5 transition-colors hover:text-ink">Windows Installer</Link></li>
                <li><Link to="/live" className="inline-flex py-0.5 transition-colors hover:text-ink">Live Agent Console</Link></li>
                <li><Link to="/html-dev" className="inline-flex py-0.5 transition-colors hover:text-ink">Sample Preview</Link></li>
                <li><Link to="/docs/integrations" className="inline-flex py-0.5 transition-colors hover:text-ink">Client Integrations</Link></li>
              </ul>
            </div>

            <div className="col-span-1 lg:col-span-3">
              <h3 className="font-display text-xs font-semibold text-ink">Documentation</h3>
              <ul className="mt-3 space-y-2 text-xs text-ink-muted">
                <li><Link to="/docs/installation" className="inline-flex py-0.5 transition-colors hover:text-ink">Installation</Link></li>
                <li><Link to="/docs/security" className="inline-flex py-0.5 transition-colors hover:text-ink">Security Model</Link></li>
                <li><Link to="/docs/architecture" className="inline-flex py-0.5 transition-colors hover:text-ink">Architecture</Link></li>
                <li><Link to="/docs/configuration" className="inline-flex py-0.5 transition-colors hover:text-ink">Configuration</Link></li>
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1 lg:col-span-3">
              <h3 className="font-display text-xs font-semibold text-ink">Reference</h3>
              <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-ink-muted sm:grid-cols-1">
                <li><Link to="/docs/api" className="inline-flex py-0.5 transition-colors hover:text-ink">Local API Contracts</Link></li>
                <li><Link to="/docs/troubleshooting" className="inline-flex py-0.5 transition-colors hover:text-ink">Troubleshooting</Link></li>
                <li>
                  <a href={BRAND.installerPath} download={BRAND.installerFilename} className="inline-flex py-0.5 transition-colors hover:text-ink">
                    {BRAND.installerFilename}
                  </a>
                </li>
                <li>
                  <a href={BRAND.assets.windowsIco} download="hostline.ico" className="inline-flex py-0.5 transition-colors hover:text-ink">
                    Windows ICO Asset
                  </a>
                </li>
                <li>
                  <a
                    href={BRAND.repositoryUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex py-0.5 transition-colors hover:text-ink"
                  >
                    GitHub Repository
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-line pt-6 text-xs text-ink-subtle sm:flex-row sm:items-center">
            <span>
              © {BRAND.copyrightYear} {BRAND.legalName} ·{' '}
              <a href={BRAND.url} className="transition-colors hover:text-ink">
                {BRAND.domain}
              </a>
            </span>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <Link to="/docs/security" className="transition-colors hover:text-ink">
                Security
              </Link>
              <a
                href={BRAND.securityUrl}
                target="_blank"
                rel="noreferrer"
                className="transition-colors hover:text-ink"
              >
                Advisories
              </a>
              <a
                href={BRAND.repositoryUrl}
                target="_blank"
                rel="noreferrer"
                className="transition-colors hover:text-ink"
              >
                GitHub
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
