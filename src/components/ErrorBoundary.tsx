import React from 'react';
import { RefreshCw } from 'lucide-react';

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
      message: error?.message || 'Ocorreu um erro inesperado ao carregar o CorteStudio.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('CorteStudio ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-[#F6F8FC] dark:bg-[#0D1018] p-6 text-slate-900 dark:text-slate-100">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-6 text-center shadow-xl">
            <h1 className="font-display text-xl font-bold">Algo saiu do previsto</h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Não foi possível concluir esta operação. Recarregue a página para continuar editando seus vídeos.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="studio-cta mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Recarregar CorteStudio</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
