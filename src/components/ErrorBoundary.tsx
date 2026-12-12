import React from 'react';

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
      message: error?.message || 'An unexpected application error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as {
          error?: string;
          operationType?: string;
          path?: string;
        };
        if (parsed?.error) {
          friendly = `Database access issue (${parsed.operationType || 'operation'} on ${parsed.path || 'record'}): ${parsed.error}`;
        }
      } catch {
        // plain error message
      }

      return (
        <div className="flex min-h-screen w-full items-center justify-center bg-[var(--hush-bg)] p-6 text-[var(--hush-ink)]">
          <div className="w-full max-w-md rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card)] p-6 shadow-2xl">
            <h2 className="font-display text-lg font-semibold">
              Something interrupted Hush
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--hush-muted)]">
              {friendly}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[var(--hush-accent)] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-95"
            >
              Reload Workspace
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
