import React from 'react';
import {AlertTriangle, RefreshCw} from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  {children: React.ReactNode},
  ErrorBoundaryState
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let displayMsg = error.message || 'Ocurrió un error inesperado.';
    try {
      const parsed = JSON.parse(displayMsg) as {error?: string; operationType?: string; path?: string};
      if (parsed && parsed.error) {
        displayMsg = `Error de acceso a datos (${parsed.operationType || 'operación'}): ${parsed.error}`;
      }
    } catch {
      // plain string error
    }
    return {hasError: true, message: displayMsg};
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FFFDFD] p-6">
          <div className="max-w-md w-full rounded-2xl border border-[#F2CACA] bg-white p-6 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 mx-auto rounded-full bg-[#FDF0F0] text-[#993333] flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="font-editorial text-2xl font-semibold text-[#2D2226]">
              Algo salió mal en Nissy Glow
            </h1>
            <p className="text-xs text-[#6E5A61] break-words">{this.state.message}</p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => this.setState({hasError: false, message: ''})}
                className="inline-flex items-center gap-2 rounded-xl border border-[#E2D4D8] bg-white px-4 py-2.5 text-xs font-semibold text-[#2D2226] hover:bg-[#FDF6F8] cursor-pointer"
              >
                <span>Intentar continuar</span>
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#B85A74] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Recargar tienda</span>
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
