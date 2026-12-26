import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { BackButton } from '../components/BackButton';
import { BRAND } from '../config/brand';
import { useGsapMotion } from '../utils/gsapMotion';

interface LegalDocProps {
  mode: 'privacy' | 'terms';
}

const PRIVACY_SECTIONS = [
  {
    title: '1. Zero Telemetry & Zero Cloud Accounts',
    body: [
      'Hostline is architected to operate offline-first on your Windows workstation. The web dashboard, sample preview (/html-dev), and local Windows agent do not embed analytics trackers, advertising pixels, behavioral telemetry, or third-party cloud databases.',
      'No personal account registration is required or offered. Your local agent binds exclusively to 127.0.0.1 (loopback) by default, meaning external networks cannot reach your host directories or shell environment.',
    ],
  },
  {
    title: '2. Local Credential & DPAPI Vault Handling',
    body: [
      'Operator and MCP client credentials generated during local installation are encrypted at rest using Windows Data Protection API (DPAPI, CurrentUser scope) inside vault.dpapi.json. Secret values are never silently duplicated into plaintext unless an operator explicitly passes opt-in CLI switches.',
      'When you connect the /live console in your browser to 127.0.0.1:48721, your entered operator Bearer token and CSRF token reside strictly in volatile browser memory (React state) and are never persisted to localStorage, cookies, or any remote server.',
    ],
  },
  {
    title: '3. Local Filesystem & Developer Tool Discovery',
    body: [
      'Fresh Hostline installations start with zero allowlisted directories. External AI apps connected over MCP can only inspect or edit files inside folders you explicitly permit, subject to canonical path validation and symlink/reparse-point blocking.',
      'On-demand Scan & Sync collects metadata on developer runtimes, SDKs, and drive free space locally without indexing personal user documents.',
    ],
  },
  {
    title: '4. External Icon & Release Assets',
    body: [
      'The public web interface loads open-source SVG brand icons from jsDelivr CDN (homarr-labs/dashboard-icons) using strict no-referrer policy. Windows setup downloads archives solely from the official GitHub repository when explicitly confirmed by you inside the terminal.',
    ],
  },
];

const TERMS_SECTIONS = [
  {
    title: '1. Scope & Acceptance',
    body: [
      `By downloading, installing, or operating ${BRAND.name} (software, scripts, documentation, and the local MCP agent), you agree to evaluate and run these tools responsibly on hardware you are authorized to administer.`,
    ],
  },
  {
    title: '2. Explicit User Confirmation & System Safety',
    body: [
      'Hostline enforces explicit confirmation checkpoints before modifying Windows directories, installing dependencies via winget, running write/delete/rename operations from AI clients, or executing allowlisted local binaries.',
      'You remain responsible for reviewing allowlisted roots, configured executables, and approval queue requests before granting execution.',
    ],
  },
  {
    title: '3. Preview vs. Live Console Boundaries',
    body: [
      'The /html-dev route provides an isolated client-side simulation using fixture data and never touches your physical Windows system. The /live route communicates exclusively with a local Hostline agent running on your computer.',
    ],
  },
  {
    title: '4. No Warranty & Open-Source Distribution',
    body: [
      `${BRAND.name} software is provided "AS IS", without warranty of any kind, express or implied. Review the readable bootstrapper source (hostline-setup.bat) and verify release SHA-256 checksums before deployment.`,
    ],
  },
];

export function LegalPage({ mode }: LegalDocProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  useGsapMotion(rootRef, [mode]);

  const isPrivacy = mode === 'privacy';
  const sections = isPrivacy ? PRIVACY_SECTIONS : TERMS_SECTIONS;

  return (
    <div ref={rootRef} className="bg-canvas text-ink">
      <div className="hl-shell py-10 sm:py-16">
        <div data-gsap="hero" className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <BackButton fallbackTo="/" />
          <div className="flex items-center gap-5 text-xs text-ink-muted">
            <Link
              to="/privacy"
              className={`hl-link-glide ${isPrivacy ? 'font-semibold text-ink' : 'hover:text-ink'}`}
            >
              Privacy Policy
            </Link>
            <Link
              to="/terms"
              className={`hl-link-glide ${!isPrivacy ? 'font-semibold text-ink' : 'hover:text-ink'}`}
            >
              Terms of Service
            </Link>
          </div>
        </div>

        <div className="max-w-4xl">
          <h1 data-gsap="hero" className="font-display text-3xl font-medium tracking-tight text-ink sm:text-4xl">
            {isPrivacy ? 'Privacy Policy' : 'Terms of Service'}
          </h1>
          <p data-gsap="hero" className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
            {isPrivacy
              ? `${BRAND.name} operates locally on your Windows workstation with zero cloud telemetry, zero user tracking, and Windows DPAPI secret sealing.`
              : `Clear operational terms governing local installation, AI client orchestration, and open-source use of ${BRAND.name}.`}
          </p>

          <div data-gsap="stagger-group" className="mt-10 space-y-6">
            {sections.map((sec) => (
              <section
                key={sec.title}
                data-gsap="stagger-item"
                className="hl-card rounded-xl border border-line bg-surface p-6"
              >
                <h2 className="font-display text-base font-semibold text-ink sm:text-lg">
                  {sec.title}
                </h2>
                <div className="mt-3 space-y-3 text-sm leading-relaxed text-ink-muted">
                  {sec.body.map((para) => (
                    <p key={para}>{para}</p>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
