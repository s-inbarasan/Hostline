import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { BRAND } from '../config/brand';
import { BrandLogo } from './BrandLogo';
import { ServiceIcon } from './ServiceIcon';
import { ThemeToggle } from './ThemeToggle';
import { WindowsMark } from './WindowsMark';

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/download', label: 'Download' },
  { to: '/web-ai', label: 'Web AI' },
  { to: '/html-dev', label: 'Preview' },
  { to: '/live', label: 'Console' },
];

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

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

  const isNavActive = (to: string) => {
    if (to === '/') return pathname === '/';
    if (to === '/docs') return pathname.startsWith('/docs');
    return pathname.startsWith(to);
  };

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-canvas text-ink">
      {/* Header matching page tonal canvas with clean borderless hover targets */}
      <header className="sticky top-0 z-40 bg-canvas/85 backdrop-blur-md">
        <div className="hl-shell flex h-16 items-center justify-between gap-3 md:gap-6 lg:gap-8">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="shrink-0 transition-opacity duration-150 hover:opacity-80"
          >
            <BrandLogo size="md" />
          </Link>

          <nav className="hidden items-center gap-5 text-[13px] font-medium md:flex lg:gap-8" aria-label="Primary">
            {NAV_LINKS.map((link) => {
              const active = isNavActive(link.to);
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`hl-link-glide whitespace-nowrap shrink-0 py-1 transition-colors ${
                    active ? 'text-ink font-semibold' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <span>{link.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute right-0 -bottom-0.5 left-0 h-[1.5px] bg-[#2563eb]"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <a
              href={BRAND.repositoryUrl}
              target="_blank"
              rel="noreferrer"
              aria-label="Hostline on GitHub"
              title="GitHub Repository"
              className="hl-hover-lift hidden h-8 w-8 shrink-0 items-center justify-center opacity-80 hover:opacity-100 sm:inline-flex"
            >
              <ServiceIcon name="github" size={18} />
            </a>
            <ThemeToggle compact />
            <Link to="/download" className="hl-btn-download hl-btn-sm hidden md:inline-flex">
              <WindowsMark size={13} />
              <span>Download Setup</span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-controls="public-mobile-nav"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-ink transition-colors hover:bg-surface-subtle md:hidden"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <div
          data-gsap="scroll-progress"
          className="h-[1.5px] w-full origin-left scale-x-0 bg-[#2563eb]/70"
          aria-hidden="true"
        />
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 top-16 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <nav
            id="public-mobile-nav"
            aria-label="Mobile"
            className="relative border-b border-line bg-canvas px-5 py-5 shadow-xl"
          >
            <div className="flex flex-col space-y-1">
              {NAV_LINKS.map((link) => {
                const active = isNavActive(link.to);
                return (
                  <Link
                    key={link.to}
                    to={link.to}
                    onClick={() => setMobileOpen(false)}
                    className={`flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-surface-subtle text-ink font-semibold'
                        : 'text-ink-muted hover:bg-surface hover:text-ink'
                    }`}
                  >
                    <span>{link.label}</span>
                  </Link>
                );
              })}
            </div>
            <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs text-ink-subtle">Appearance</span>
                <ThemeToggle />
              </div>
              <Link
                to="/download"
                onClick={() => setMobileOpen(false)}
                className="hl-btn-download w-full min-h-[44px]"
              >
                <WindowsMark size={14} />
                <span>Download Setup</span>
              </Link>
              <div className="flex items-center justify-center gap-6 pt-2 text-xs text-ink-muted">
                <a
                  href={BRAND.repositoryUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 hover:text-ink"
                >
                  <ServiceIcon name="github" size={16} />
                  <span>GitHub</span>
                </a>
                <a
                  href={BRAND.supportUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 hover:text-ink"
                >
                  <ServiceIcon name="buymeacoffee" size={16} />
                  <span>Buy me a coffee</span>
                </a>
              </div>
            </div>
          </nav>
        </div>
      )}

      <main className="flex-1">{children}</main>

      {/* Cohesive Footer matching canvas ground */}
      <footer className="border-t border-line bg-canvas">
        <div className="hl-shell py-12 sm:py-16">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col justify-between lg:col-span-5">
              <div>
                <Link to="/" className="inline-flex transition-opacity hover:opacity-80">
                  <BrandLogo size="sm" />
                </Link>
                <p className="mt-3 max-w-md text-xs leading-relaxed text-ink-muted sm:text-[13px]">
                  Local-first Windows orchestration for ChatGPT, Claude, Codex, and Antigravity CLI.
                </p>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-6">
                <a
                  href={BRAND.repositoryUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="hl-hover-lift inline-flex items-center gap-2 text-xs font-medium text-ink-muted hover:text-ink"
                >
                  <ServiceIcon name="github" size={16} />
                  <span>GitHub</span>
                </a>
                <a
                  href={BRAND.supportUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="hl-hover-lift inline-flex items-center gap-2 text-xs font-medium text-ink-muted hover:text-ink"
                >
                  <ServiceIcon name="buymeacoffee" size={16} />
                  <span>Buy me a coffee</span>
                </a>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-7">
              <div>
                <h3 className="font-display text-xs font-semibold text-ink">Product</h3>
                <ul className="mt-3.5 space-y-2.5 text-xs text-ink-muted">
                  <li><Link to="/" className="hl-link-glide py-0.5 hover:text-ink">Home</Link></li>
                  <li><Link to="/download" className="hl-link-glide py-0.5 hover:text-ink">Windows Installer</Link></li>
                  <li><Link to="/web-ai" className="hl-link-glide py-0.5 hover:text-ink">Web AI Setup</Link></li>
                  <li><Link to="/html-dev" className="hl-link-glide py-0.5 hover:text-ink">Sample Preview</Link></li>
                  <li><Link to="/live" className="hl-link-glide py-0.5 hover:text-ink">Live Agent Console</Link></li>
                </ul>
              </div>

              <div>
                <h3 className="font-display text-xs font-semibold text-ink">Documentation</h3>
                <ul className="mt-3.5 space-y-2.5 text-xs text-ink-muted">
                  <li><Link to="/docs/installation" className="hl-link-glide py-0.5 hover:text-ink">Installation</Link></li>
                  <li><Link to="/docs/integrations" className="hl-link-glide py-0.5 hover:text-ink">AI Client Setup</Link></li>
                  <li><Link to="/docs" className="hl-link-glide py-0.5 hover:text-ink">All Docs</Link></li>
                  <li><Link to="/docs/security" className="hl-link-glide py-0.5 hover:text-ink">Security Model</Link></li>
                  <li><Link to="/docs/troubleshooting" className="hl-link-glide py-0.5 hover:text-ink">Troubleshooting</Link></li>
                </ul>
              </div>

              <div className="col-span-2 sm:col-span-1">
                <h3 className="font-display text-xs font-semibold text-ink">Legal &amp; Source</h3>
                <ul className="mt-3.5 grid grid-cols-2 gap-2.5 text-xs text-ink-muted sm:grid-cols-1">
                  <li><Link to="/privacy" className="hl-link-glide py-0.5 hover:text-ink">Privacy Policy</Link></li>
                  <li><Link to="/terms" className="hl-link-glide py-0.5 hover:text-ink">Terms of Service</Link></li>
                  <li><Link to="/docs/api" className="hl-link-glide py-0.5 hover:text-ink">API Reference</Link></li>
                  <li>
                    <a href={BRAND.installerPath} download={BRAND.installerFilename} className="hl-link-glide py-0.5 hover:text-ink">
                      {BRAND.installerFilename}
                    </a>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-line pt-6 text-xs text-ink-subtle sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span>
                © {BRAND.copyrightYear} {BRAND.legalName} ·{' '}
                <a href={BRAND.url} className="hl-link-glide hover:text-ink">
                  {BRAND.domain}
                </a>
              </span>
              <Link to="/privacy" className="hl-link-glide hover:text-ink">
                Privacy Policy
              </Link>
              <Link to="/terms" className="hl-link-glide hover:text-ink">
                Terms
              </Link>
              <a
                href={BRAND.securityUrl}
                target="_blank"
                rel="noreferrer"
                className="hl-link-glide hover:text-ink"
              >
                Security Advisories
              </a>
            </div>
            <ThemeToggle />
          </div>
        </div>
      </footer>
    </div>
  );
}
