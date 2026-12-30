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
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  override componentDidCatch(_error: Error) {
    // Intentionally silent in production UI — no stack trace or telemetry leaked.
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.assign('/');
  };

  override render() {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-6 py-12 text-center text-ink">
          <div className="w-full max-w-md space-y-5 rounded-2xl border border-line bg-card p-8 shadow-xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-gold/40 bg-gold/10 text-gold">
              <AlertTriangle className="h-6 w-6" strokeWidth={1.8} />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-display text-xl font-semibold tracking-tight">
                Something went wrong
              </h1>
              <p className="text-sm leading-relaxed text-muted">
                PRIVATECHAT hit an unexpected error while rendering this view. Your encrypted
                messages and local device key remain untouched.
              </p>
            </div>
            {this.state.message && (
              <p className="rounded-lg border border-line bg-surface px-3 py-2 font-mono text-xs text-muted break-words">
                {this.state.message}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-violet px-4 py-2 text-sm font-semibold text-white hover:bg-violet/90 transition-colors cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Reload Page</span>
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex min-h-[42px] items-center rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium text-ink hover:border-violet/60 transition-colors cursor-pointer"
              >
                Go Home
              </button>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
