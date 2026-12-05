import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Bot, History, RotateCcw, Send, Sparkles, TrendingUp } from 'lucide-react';
import { api } from '../api/client';
import { safeNum, safeText, usePersistentState } from '../utils/persist';

export default function AssistantView({ symbol, activeProvider, onOpenSettings }) {
  const [subtab, setSubtab] = usePersistentState('vt.assistant.subtab', 'chat'); // 'chat' | 'memory' | 'library'

  // Chat state (persisted across reloads)
  const [messages, setMessages] = usePersistentState('vt.assistant.messages', [
    {
      role: 'assistant',
      content: `Connected to Vibe Trading AI (${activeProvider || 'configured LLM'}). Ask me to analyse ${symbol}, compare stocks, check FII/DII flows, or explain an options setup.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  // Memory & Drift
  const [memoryData, setMemoryData] = usePersistentState('vt.assistant.memory', null);
  const [driftData, setDriftData] = usePersistentState('vt.assistant.drift', null);

  // Strategy Library
  const [strategies, setStrategies] = usePersistentState('vt.assistant.strategies', []);
  const [stratFilter, setStratFilter] = usePersistentState('vt.assistant.stratFilter', 'all');
  const [stratSearch, setStratSearch] = usePersistentState('vt.assistant.stratSearch', '');

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (subtab === 'memory') {
      Promise.allSettled([api.memory(), api.drift()]).then(([mRes, dRes]) => {
        if (mRes.status === 'fulfilled') setMemoryData(mRes.value);
        if (dRes.status === 'fulfilled') setDriftData(dRes.value);
      });
    } else if (subtab === 'library' && strategies.length === 0) {
      api
        .strategyLibrary(null, 'all')
        .then((res) => setStrategies(res?.strategies || []))
        .catch(() => {});
    }
  }, [subtab]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!input.trim() || sending) return;
    const text = input.trim();
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content: text }]);
    setSending(true);
    try {
      const res = await api.chat(text, 'web-assistant');
      setMessages((prev) => [...prev, { role: 'assistant', content: res.response }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: `Error: ${err.message}`, isError: true },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleReset = async () => {
    await api.resetChat('web-assistant').catch(() => {});
    setMessages([
      {
        role: 'assistant',
        content: `Conversation context cleared. Ready for your next query on ${symbol} or Indian markets.`,
      },
    ]);
  };

  const safeMessages = Array.isArray(messages) ? messages : [];
  const safeStrategies = Array.isArray(strategies) ? strategies : [];
  const filteredStrategies = safeStrategies.filter((s) => {
    if (stratFilter !== 'all' && s?.type !== stratFilter) return false;
    const q = String(stratSearch || '').toLowerCase();
    if (
      q &&
      !String(s?.name || '').toLowerCase().includes(q) &&
      !String(s?.category || '').toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-xl border border-white/[0.08] bg-[#0c1017] p-1 text-xs font-medium">
          {[
            ['chat', 'AI Trading Agent', Bot],
            ['memory', 'Trade Memory & Drift', History],
            ['library', 'Strategy Library (58)', BookOpen],
          ].map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setSubtab(id)}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg transition ${
                subtab === id
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {subtab === 'chat' && (
          <div className="flex items-center gap-2">
            <button
              onClick={onOpenSettings}
              className="text-xs px-3 py-1.5 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.07] text-slate-300 transition"
            >
              Provider: <span className="font-mono text-emerald-400">{activeProvider || 'unset'}</span>
            </button>
            <button
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.07] text-slate-300 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        )}
      </div>

      {/* Chat Tab */}
      {subtab === 'chat' && (
        <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] flex flex-col h-[calc(100vh-210px)] min-h-[460px]">
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {safeMessages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m?.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[82%] rounded-xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap ${
                    m?.role === 'user'
                      ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-50'
                      : m?.isError
                      ? 'bg-rose-500/10 border border-rose-500/30 text-rose-300'
                      : 'bg-white/[0.03] border border-white/[0.07] text-slate-200'
                  }`}
                >
                  {safeText(m?.content, '')}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="rounded-xl px-4 py-3 bg-white/[0.03] border border-white/[0.07] text-xs text-slate-400 flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400 animate-spin" />
                  Gathering market tools & reasoning...
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <div className="border-t border-white/[0.07] p-3.5 space-y-2.5 bg-[#090c12] rounded-b-xl">
            <div className="flex flex-wrap gap-1.5">
              {[
                `Analyse ${symbol} technicals & fundamentals`,
                `What are FII/DII flows signalling today?`,
                `Compare ${symbol} vs sector peers`,
                `Compute DCF valuation for ${symbol}`,
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => setInput(prompt)}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.06] text-slate-400 hover:text-slate-200 transition"
                >
                  {prompt}
                </button>
              ))}
            </div>
            <form onSubmit={handleSend} className="flex gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask the trading AI agent anything..."
                className="flex-1 px-3.5 py-2.5 rounded-lg bg-white/[0.04] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/50"
              />
              <button
                type="submit"
                disabled={sending}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Memory & Drift Tab */}
      {subtab === 'memory' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-white">Performance & Drift</h2>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1.5 border-b border-white/[0.05]">
                <span className="text-slate-400">Logged Analyses</span>
                <span className="font-mono text-white">{memoryData?.stats?.total_analyses ?? 0}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/[0.05]">
                <span className="text-slate-400">Win Rate</span>
                <span className="font-mono text-emerald-400">
                  {memoryData?.stats?.win_rate != null
                    ? `${Number(memoryData.stats.win_rate).toFixed(1)}%`
                    : '—'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/[0.05]">
                <span className="text-slate-400">Drift Status</span>
                <span className="font-mono text-cyan-300">{driftData?.status || 'STABLE'}</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 rounded-xl border border-white/[0.07] bg-[#0c1017] p-5">
            <h2 className="text-sm font-semibold text-white mb-3">Recent Stored Analyses</h2>
            {!(memoryData?.records || []).length ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No trade analyses stored yet. Run a 7-Agent Analysis to record verdicts here.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-white/[0.06]">
                      <th className="pb-2">Date</th>
                      <th className="pb-2">Symbol</th>
                      <th className="pb-2">Verdict</th>
                      <th className="pb-2 text-right">Conf</th>
                      <th className="pb-2 text-right">Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04]">
                    {(Array.isArray(memoryData?.records) ? memoryData.records : []).map((r, idx) => (
                      <tr key={r?.id ?? idx}>
                        <td className="py-2 font-mono text-slate-400">{String(r?.timestamp || '').slice(0, 10) || '—'}</td>
                        <td className="py-2 font-semibold text-white">{safeText(r?.symbol)}</td>
                        <td className="py-2 font-mono text-cyan-300">{safeText(r?.verdict)}</td>
                        <td className="py-2 text-right font-mono text-slate-300">{safeNum(r?.confidence) ?? 0}%</td>
                        <td className="py-2 text-right font-mono text-slate-400">{safeText(r?.outcome, 'OPEN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Strategy Library Tab */}
      {subtab === 'library' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2 text-xs">
              {['all', 'options', 'technical'].map((t) => (
                <button
                  key={t}
                  onClick={() => setStratFilter(t)}
                  className={`px-3 py-1.5 rounded-lg capitalize border transition ${
                    stratFilter === t
                      ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                      : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <input
              value={stratSearch}
              onChange={(e) => setStratSearch(e.target.value)}
              placeholder="Filter strategies by name or category..."
              className="w-64 px-3 py-1.5 rounded-lg bg-[#0c1017] border border-white/10 text-xs text-white placeholder:text-slate-500"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredStrategies.map((s, idx) => (
              <div
                key={`${safeText(s?.type, 's')}-${safeText(s?.id, idx)}`}
                className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-4 space-y-2 hover:border-white/[0.15] transition"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-semibold text-white">{safeText(s?.name)}</div>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-white/[0.06] text-cyan-300">
                    {safeText(s?.type)}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-500">
                  {safeText(s?.category)} · {safeText(s?.complexity)}
                </div>
                <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">{safeText(s?.explanation, '')}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
