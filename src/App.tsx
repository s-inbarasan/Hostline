import { useEffect } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { ThemeProvider } from './theme/ThemeContext';
import { PublicLayout } from './components/PublicLayout';
import { LandingPage } from './pages/LandingPage';
import { DownloadPage } from './pages/DownloadPage';
import { DocsPage } from './pages/DocsPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

function NotFoundPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-xl px-6 py-24 text-center">
        <p className="font-mono text-xs text-ink-subtle">404</p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-ink">Page not found</h1>
        <p className="mt-2 text-sm text-ink-muted">
          The requested route does not exist on this site.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            to="/"
            className="rounded-md bg-ink px-4 py-2 text-xs font-medium text-canvas hover:opacity-90"
          >
            Back to home
          </Link>
          <Link
            to="/html-dev"
            className="rounded-md border border-line bg-canvas px-4 py-2 text-xs font-medium text-ink hover:bg-surface"
          >
            Open sample preview
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <ScrollToTop />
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
          <Route path="/html-dev" element={<DashboardPage />} />
          <Route path="/html-dev/:section" element={<DashboardPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  );
}
