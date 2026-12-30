'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  onResetToStart: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Unexpected rendering error.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[ReaderStage ErrorBoundary]', error, info.componentStack);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, message: '' });
  };

  private handleHome = (): void => {
    this.setState({ hasError: false, message: '' });
    this.props.onResetToStart();
  };

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;

    return (
      <section
        role="alert"
        className="tm-folio-stage tm-folio-corners mx-auto flex w-full max-w-3xl flex-col items-center justify-center gap-4 rounded-2xl px-6 py-12 text-center"
      >
        <div
          className="flex h-11 w-11 items-center justify-center rounded-full border"
          style={{
            borderColor: 'var(--status-grammar)',
            color: 'var(--status-grammar)',
          }}
        >
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold">
            பாடலைக் காண்பிக்க முடியவில்லை
          </h2>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            {this.state.message}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={this.handleRetry}
            className="inline-flex min-h-10 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-opacity hover:opacity-85"
            style={{
              borderColor: 'var(--accent-primary)',
              color: 'var(--text-primary)',
            }}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>மீண்டும் முயல்க</span>
          </button>
          <button
            type="button"
            onClick={this.handleHome}
            className="inline-flex min-h-10 items-center rounded-full border px-4 py-2 text-sm font-medium transition-opacity hover:opacity-85"
            style={{
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-secondary)',
            }}
          >
            பாடல் #1 செல்லவும்
          </button>
        </div>
      </section>
    );
  }
}
