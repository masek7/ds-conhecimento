import * as React from 'react';
import { ErrorState } from './state-views';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message =
      error instanceof Error
        ? error.message
        : 'Ocorreu uma falha inesperada na interface.';
    return { hasError: true, errorMessage: message };
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-surface-secondary p-6">
          <ErrorState
            title="Erro inesperado de renderização"
            message={this.state.errorMessage}
            onRetry={this.handleReset}
            showBackToCatalog={false}
          />
        </div>
      );
    }

    return this.props.children;
  }
}
