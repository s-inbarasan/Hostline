import { useEffect } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { ThemeProvider } from './theme/ThemeContext';
import { PublicLayout } from './components/PublicLayout';
import { LandingPage } from './pages/LandingPage';
import { DownloadPage } from './pages/DownloadPage';
import { DocsPage } from './pages/DocsPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { LiveAgentPage } from './pages/LiveAgentPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PrecisionCursor } from './components/PrecisionCursor';
import { LegalPage } from './pages/LegalPage';
import { WebAiSetupPage } from './pages/WebAiSetupPage';
import { useViewportProfile } from './utils/useViewportProfile';

import { BRAND } from './config/brand';

function ViewportSync() {
  useViewportProfile();
  return null;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

function RouteMeta() {
  const { pathname } = useLocation();
  useEffect(() => {
    const normalizedPath = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
    const canonicalUrl =
      normalizedPath === '/'
        ? BRAND.url
        : `${BRAND.url.replace(/\/+$/, '')}${normalizedPath}`;
    const isPreview = normalizedPath.startsWith('/html-dev') || normalizedPath.startsWith('/live');

    const setMeta = (selector: string, attr: 'href' | 'content', value: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute(attr, value);
    };

    setMeta('link[rel="canonical"]', 'href', canonicalUrl);
    setMeta('meta[property="og:url"]', 'content', canonicalUrl);
    setMeta('meta[name="twitter:url"]', 'content', canonicalUrl);
    setMeta('meta[name="robots"]', 'content', isPreview ? 'noindex, nofollow' : 'index, follow');
  }, [pathname]);
  return null;
}

function NotFoundPage() {
  return (
    <PublicLayout>
      <div className="hl-shell py-24 text-center">
        <p className="font-mono text-xs text-ink-subtle">404</p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-ink">Page not found</h1>
        <p className="mt-2 text-sm text-ink-muted">
          The requested route does not exist on this site.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to="/" className="hl-btn-primary">
            Back to home
          </Link>
          <Link to="/html-dev" className="hl-btn-secondary">
            Open sample preview
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ViewportSync />
        <PrecisionCursor />
        <BrowserRouter>
          <ScrollToTop />
          <RouteMeta />
          <Routes>
            <Route
              path="/"
              element={
                <PublicLayout>
                  <LandingPage />
                </PublicLayout>
              }
            />
            <Route
              path="/download"
              element={
                <PublicLayout>
                  <DownloadPage />
                </PublicLayout>
              }
            />
            <Route
              path="/docs"
              element={
                <PublicLayout>
                  <DocsPage />
                </PublicLayout>
              }
            />
            <Route
              path="/docs/:slug"
              element={
                <PublicLayout>
                  <DocsPage />
                </PublicLayout>
              }
            />
            <Route
              path="/privacy"
              element={
                <PublicLayout>
                  <LegalPage mode="privacy" />
                </PublicLayout>
              }
            />
            <Route
              path="/terms"
              element={
                <PublicLayout>
                  <LegalPage mode="terms" />
                </PublicLayout>
              }
            />
            <Route
              path="/web-ai"
              element={
                <PublicLayout>
                  <WebAiSetupPage />
                </PublicLayout>
              }
            />
            <Route path="/live" element={<LiveAgentPage />} />
            <Route path="/html-dev" element={<DashboardPage />} />
            <Route path="/html-dev/:section" element={<DashboardPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
