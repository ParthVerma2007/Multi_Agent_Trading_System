import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  BrainCircuit,
  Calculator,
  Cpu,
  LayoutDashboard,
  LineChart,
  Search,
  Settings,
} from 'lucide-react';
import { api } from './api/client';
import { usePersistentState } from './utils/persist';
import ErrorBoundary from './components/ErrorBoundary';
import OverviewView from './components/OverviewView';
import ResearchView from './components/ResearchView';
import QuantView from './components/QuantView';
import OptionsView from './components/OptionsView';
import AssistantView from './components/AssistantView';
import SettingsModal from './components/SettingsModal';

const QUICK_SYMBOLS = ['RELIANCE', 'TCS', 'INFY', 'HDFCBANK', 'ICICIBANK', 'NIFTY', 'BANKNIFTY'];

const NAV_ITEMS = [
  { id: 'overview', label: 'Market Pulse', icon: LayoutDashboard },
  { id: 'research', label: 'AI Research', icon: BrainCircuit },
  { id: 'quant', label: 'Quant & DCF', icon: Calculator },
  { id: 'options', label: 'Options & GEX', icon: LineChart },
  { id: 'assistant', label: 'Agent & Library', icon: Bot },
];

const VALID_TABS = new Set(NAV_ITEMS.map((n) => n.id));

export default function App() {
  const [storedTab, setStoredTab] = usePersistentState('vt.activeTab', 'overview');
  const activeTab = VALID_TABS.has(storedTab) ? storedTab : 'overview';
  const setActiveTab = (tab) => setStoredTab(VALID_TABS.has(tab) ? tab : 'overview');

  const [symbol, setSymbol] = usePersistentState('vt.symbol', 'RELIANCE');
  const [searchInput, setSearchInput] = useState('');
  const [backendOnline, setBackendOnline] = useState(null);
  const [activeProvider, setActiveProvider] = usePersistentState('vt.activeProvider', '');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const refreshSystemStatus = async () => {
    try {
      await api.health();
      setBackendOnline(true);
      const prov = await api.getProvider().catch(() => null);
      if (prov?.current) setActiveProvider(prov.current);
    } catch {
      setBackendOnline(false);
    }
  };

  useEffect(() => {
    refreshSystemStatus();
    const id = setInterval(refreshSystemStatus, 30000);
    return () => clearInterval(id);
  }, []);

  const handleSymbolSubmit = (e) => {
    e.preventDefault();
    const cleaned = searchInput.trim().toUpperCase();
    if (!cleaned) return;
    setSymbol(cleaned);
    setSearchInput('');
    if (activeTab === 'overview') setActiveTab('research');
  };

  const selectSymbolAndOpenResearch = (sym) => {
    setSymbol(sym.toUpperCase());
    setActiveTab('research');
  };

  return (
    <div className="min-h-screen bg-[#07090d] text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#07090d]/90 backdrop-blur-md">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/20">
              VT
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-white leading-none">
                Vibe Trading
              </div>
              <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                NSE · BSE · NFO QUANT TERMINAL
              </div>
            </div>
          </div>

          {/* Global Symbol Search + Quick Tickers */}
          <div className="hidden md:flex items-center gap-2 flex-1 max-w-2xl">
            <form onSubmit={handleSymbolSubmit} className="relative flex-1 max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={`Search NSE symbol (active: ${symbol})...`}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/50"
              />
            </form>
            <div className="flex items-center gap-1 overflow-x-auto">
              {QUICK_SYMBOLS.map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    setSymbol(s);
                    if (activeTab === 'overview') setActiveTab('research');
                  }}
                  className={`px-2 py-1 rounded text-[11px] font-mono transition ${
                    symbol === s
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'text-slate-400 hover:text-white hover:bg-white/[0.05] border border-transparent'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Right Status + AI Provider Pill */}
          <div className="flex items-center gap-2.5">
            <div
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-white/[0.08] bg-white/[0.02] text-[11px] font-mono"
              title="FastAPI Backend Status"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  backendOnline === true
                    ? 'bg-emerald-400 animate-pulse-glow'
                    : backendOnline === false
                    ? 'bg-rose-500'
                    : 'bg-amber-400'
                }`}
              />
              <span className="text-slate-300 hidden sm:inline">
                {backendOnline === true ? 'API :8765' : backendOnline === false ? 'API Offline' : 'Connecting'}
              </span>
            </div>

            <button
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] text-xs font-medium text-slate-200 transition"
            >
              <Cpu className={`w-3.5 h-3.5 ${activeProvider === 'nvidia' ? 'text-[#76b900]' : 'text-cyan-400'}`} />
              <span className="font-mono uppercase text-[11px]">
                {activeProvider || 'Setup AI'}
              </span>
              <Settings className="w-3 h-3 text-slate-400" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <div className="flex-1 max-w-[1600px] w-full mx-auto flex flex-col md:flex-row">
        {/* Left Navigation Rail */}
        <aside className="md:w-56 shrink-0 border-b md:border-b-0 md:border-r border-white/[0.07] p-3 flex md:flex-col gap-1 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium whitespace-nowrap transition ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="hidden md:block mt-auto pt-4 border-t border-white/[0.06] px-2 space-y-1.5">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
              Active Symbol
            </div>
            <div className="flex items-center justify-between text-xs font-mono text-white">
              <span>{symbol}</span>
              <Activity className="w-3.5 h-3.5 text-emerald-400" />
            </div>
          </div>
        </aside>

        {/* Workspace Content */}
        <main className="flex-1 p-4 sm:p-6 overflow-x-hidden">
          <ErrorBoundary key={activeTab} title={`Unable to render ${activeTab} panel`}>
            {activeTab === 'overview' && <OverviewView onSelectSymbol={selectSymbolAndOpenResearch} />}
            {activeTab === 'research' && (
              <ResearchView
                symbol={symbol}
                activeProvider={activeProvider}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            )}
            {activeTab === 'quant' && <QuantView symbol={symbol} />}
            {activeTab === 'options' && <OptionsView symbol={symbol} />}
            {activeTab === 'assistant' && (
              <AssistantView
                symbol={symbol}
                activeProvider={activeProvider}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            )}
          </ErrorBoundary>
        </main>
      </div>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onProviderUpdated={(prov) => setActiveProvider(prov)}
      />
    </div>
  );
}
