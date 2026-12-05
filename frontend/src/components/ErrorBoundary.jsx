import React from 'react';
import { AlertTriangle, RotateCcw, Trash2 } from 'lucide-react';
import { clearAppStorage } from '../utils/persist';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('UI ErrorBoundary caught:', error, info);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  handleHardReset = () => {
    clearAppStorage();
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-xl border border-rose-500/30 bg-[#0c1017] p-6 text-slate-200 max-w-xl mx-auto my-8 space-y-4">
          <div className="flex items-center gap-2.5 text-rose-400">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h2 className="text-sm font-semibold">
              {this.props.title || 'Panel recovered from a rendering error'}
            </h2>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            {this.state.error?.message || 'Unexpected data format received from the market feed.'}
          </p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-medium transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry View
            </button>
            <button
              type="button"
              onClick={this.handleHardReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-slate-300 text-xs font-medium transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Cache & Reload
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
