import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#eef4f0] px-6 py-16">
          <div className="surface-panel max-w-lg rounded-2xl p-8 space-y-4">
            <h1 className="font-display text-xl font-bold text-[#1e2f2b]">Something went wrong</h1>
            <p className="text-sm leading-relaxed text-[#415752]">
              The application encountered an unexpected error while displaying this screen.
              Try reloading or returning to the home page.
            </p>
            <p className="rounded-lg bg-[#e9f0ec] px-3 py-2 font-mono text-xs text-[#415752] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-[#2d6f67] px-5 py-2.5 text-sm font-semibold text-[#f4faf8] hover:bg-[#235b54] cursor-pointer"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
