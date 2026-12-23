import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Hostline UI error boundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-16 text-ink">
          <div className="w-full max-w-md rounded-lg border border-line bg-surface p-6 text-center">
            <span className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-md border border-line bg-canvas text-status-err">
              <AlertTriangle className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <h1 className="mt-4 font-display text-lg font-semibold text-ink">
              Something went wrong
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-ink-muted">
              {this.state.message}
            </p>
            <div className="mt-6 flex flex-col justify-center gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-md bg-accent px-4 py-2 text-xs font-medium text-canvas transition-all duration-150 hover:bg-accent-hover active:scale-[0.99]"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Reload page</span>
              </button>
              <a
                href="/"
                className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-line bg-canvas px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle"
              >
                Back to home
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
