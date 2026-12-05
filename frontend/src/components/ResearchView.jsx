import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  BrainCircuit,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Zap,
} from 'lucide-react';
import { api, streamAnalyze } from '../api/client';
import { formatInr, safeNum, safeText, usePersistentState } from '../utils/persist';
import PriceChart from './PriceChart';

function verdictBadge(verdict) {
  const v = String(verdict || 'HOLD').toUpperCase();
  if (v.includes('BUY') || v === 'BULLISH') {
    return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
  }
  if (v.includes('SELL') || v === 'BEARISH') {
    return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
  }
  return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
}

const EMPTY_ANALYSIS = {
  quickResult: null,
  phase: 'idle',
  analysts: [],
  hintsAcked: [],
  synthesisText: '',
  fullReport: '',
  followupHistory: [],
};

export default function ResearchView({ symbol, activeProvider, onOpenSettings }) {
  const [periodDays, setPeriodDays] = usePersistentState('vt.research.periodDays', 90);
  const [quote, setQuote] = usePersistentState(`vt.research.quote.${symbol}`, null);
  const [bars, setBars] = usePersistentState(`vt.research.bars.${symbol}.${periodDays}`, []);
  const [analysis, setAnalysis] = usePersistentState(`vt.research.analysis.${symbol}`, EMPTY_ANALYSIS);

  const [chartLoading, setChartLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [quickLoading, setQuickLoading] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [streamId, setStreamId] = useState(null);
  const [streamError, setStreamError] = useState('');
  const [hintInput, setHintInput] = useState('');
  const [followupQ, setFollowupQ] = useState('');
  const [followupLoading, setFollowupLoading] = useState(false);

  const closeStreamRef = useRef(null);

  const quickResult = analysis?.quickResult || null;
  const phase = analysis?.phase || 'idle';
  const analysts = Array.isArray(analysis?.analysts) ? analysis.analysts : [];
  const hintsAcked = Array.isArray(analysis?.hintsAcked) ? analysis.hintsAcked : [];
  const synthesisText = analysis?.synthesisText || '';
  const fullReport = analysis?.fullReport || '';
  const followupHistory = Array.isArray(analysis?.followupHistory) ? analysis.followupHistory : [];

  useEffect(() => {
    let cancelled = false;
    setChartLoading(true);
    setQuoteError('');

    Promise.allSettled([api.quote(symbol), api.ohlcv(symbol, periodDays)]).then(
      ([qRes, oRes]) => {
        if (cancelled) return;
        if (qRes.status === 'fulfilled' && qRes.value) {
          setQuote(qRes.value);
        } else if (qRes.status === 'rejected') {
          setQuoteError(qRes.reason?.message || 'Quote unavailable');
        }
        if (oRes.status === 'fulfilled' && Array.isArray(oRes.value?.bars)) {
          setBars(oRes.value.bars);
        }
        setChartLoading(false);
      }
    );

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, periodDays]);

  useEffect(() => {
    return () => {
      if (closeStreamRef.current) closeStreamRef.current();
    };
  }, []);

  const handleQuickScan = async () => {
    setQuickLoading(true);
    setStreamError('');
    try {
      const res = await api.quickAnalyze(symbol);
      setAnalysis((prev) => ({ ...(prev || EMPTY_ANALYSIS), quickResult: res }));
    } catch (e) {
      setStreamError(e.message);
    } finally {
      setQuickLoading(false);
    }
  };

  const handleStartDeepStream = () => {
    if (closeStreamRef.current) closeStreamRef.current();
    setStreaming(true);
    setStreamId(null);
    setStreamError('');
    setAnalysis((prev) => ({
      ...(prev || EMPTY_ANALYSIS),
      phase: 'analysts',
      analysts: [],
      hintsAcked: [],
      synthesisText: '',
      fullReport: '',
      followupHistory: [],
    }));

    closeStreamRef.current = streamAnalyze(symbol, 'NSE', {
      onStarted: (p) => setStreamId(p?.stream_id || null),
      onAnalyst: (p) =>
        setAnalysis((prev) => {
          const cur = prev || EMPTY_ANALYSIS;
          const prevList = Array.isArray(cur.analysts) ? cur.analysts : [];
          const filtered = prevList.filter((a) => a.name !== p.name);
          return { ...cur, analysts: [...filtered, p] };
        }),
      onPhase: (ph) =>
        setAnalysis((prev) => ({ ...(prev || EMPTY_ANALYSIS), phase: String(ph || 'analysts') })),
      onHintAck: (h) =>
        setAnalysis((prev) => {
          const cur = prev || EMPTY_ANALYSIS;
          const list = Array.isArray(cur.hintsAcked) ? cur.hintsAcked : [];
          return { ...cur, hintsAcked: [...list, safeText(h, '')] };
        }),
      onSynthesis: (text) =>
        setAnalysis((prev) => ({ ...(prev || EMPTY_ANALYSIS), synthesisText: safeText(text, '') })),
      onDone: (p) => {
        const rep = safeText(p?.report, '');
        setAnalysis((prev) => {
          const cur = prev || EMPTY_ANALYSIS;
          return {
            ...cur,
            fullReport: rep,
            synthesisText: cur.synthesisText || rep,
            phase: 'done',
          };
        });
        setStreaming(false);
      },
      onError: (msg) => {
        setStreamError(safeText(msg, 'Analysis stream failed'));
        setAnalysis((prev) => ({ ...(prev || EMPTY_ANALYSIS), phase: 'error' }));
        setStreaming(false);
      },
    });
  };

  const handleStopStream = () => {
    if (closeStreamRef.current) closeStreamRef.current();
    setStreaming(false);
    setAnalysis((prev) => ({ ...(prev || EMPTY_ANALYSIS), phase: 'stopped' }));
  };

  const handleClearAnalysis = () => {
    if (closeStreamRef.current) closeStreamRef.current();
    setStreaming(false);
    setStreamError('');
    setAnalysis(EMPTY_ANALYSIS);
  };

  const handleSendHint = async (e) => {
    e.preventDefault();
    if (!streamId || !hintInput.trim()) return;
    try {
      const res = await api.analyzeHint(streamId, hintInput.trim());
      if (res?.status === 'queued') {
        setHintInput('');
      }
    } catch {
      // ignore if already in synthesis
    }
  };

  const handleFollowup = async (e) => {
    e.preventDefault();
    if (!followupQ.trim()) return;
    const q = followupQ.trim();
    setFollowupQ('');
    setAnalysis((prev) => {
      const cur = prev || EMPTY_ANALYSIS;
      return {
        ...cur,
        followupHistory: [...(cur.followupHistory || []), { role: 'user', content: q }],
      };
    });
    setFollowupLoading(true);
    try {
      const res = await api.analyzeFollowup(
        symbol,
        q,
        { analysts, synthesis_text: synthesisText, report: fullReport },
        `research-${symbol}`
      );
      setAnalysis((prev) => {
        const cur = prev || EMPTY_ANALYSIS;
        return {
          ...cur,
          followupHistory: [
            ...(cur.followupHistory || []),
            { role: 'assistant', content: safeText(res?.response, 'No response.') },
          ],
        };
      });
    } catch (err) {
      setAnalysis((prev) => {
        const cur = prev || EMPTY_ANALYSIS;
        return {
          ...cur,
          followupHistory: [
            ...(cur.followupHistory || []),
            { role: 'assistant', content: `Error: ${err.message}` },
          ],
        };
      });
    } finally {
      setFollowupLoading(false);
    }
  };

  const qChg = safeNum(quote?.change) ?? 0;
  const qChgPct = safeNum(quote?.change_pct) ?? 0;
  const chgPositive = qChg >= 0;

  return (
    <div className="space-y-5">
      {/* Quote Header Banner */}
      <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-white">{symbol}</h1>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white/[0.06] text-slate-400">
              NSE
            </span>
            {quote && (
              <span
                className={`text-xs font-mono px-2.5 py-0.5 rounded-full border ${
                  chgPositive
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                }`}
              >
                {chgPositive ? '+' : ''}
                {qChg.toFixed(2)} ({chgPositive ? '+' : ''}
                {qChgPct.toFixed(2)}%)
              </span>
            )}
          </div>
          {quote ? (
            <div className="flex flex-wrap items-center gap-5 mt-2 text-xs text-slate-400 font-mono">
              <span className="text-2xl font-bold text-white">
                ₹{formatInr(quote.last_price, 2)}
              </span>
              <span>O: ₹{formatInr(quote.open, 2)}</span>
              <span className="text-emerald-400">H: ₹{formatInr(quote.high, 2)}</span>
              <span className="text-rose-400">L: ₹{formatInr(quote.low, 2)}</span>
              <span>Vol: {formatInr(quote.volume, 0)}</span>
            </div>
          ) : (
            <div className="text-xs text-slate-500 mt-2">
              {quoteError || 'Fetching quote...'}
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex rounded-lg border border-white/10 bg-white/[0.03] p-0.5 text-xs font-mono">
            {[30, 90, 180, 365].map((d) => (
              <button
                key={d}
                onClick={() => setPeriodDays(d)}
                className={`px-2.5 py-1 rounded-md transition ${
                  periodDays === d ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {d === 365 ? '1Y' : `${d}D`}
              </button>
            ))}
          </div>

          <button
            onClick={handleQuickScan}
            disabled={quickLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 text-slate-100 transition disabled:opacity-50"
          >
            <Zap className={`w-3.5 h-3.5 text-amber-400 ${quickLoading ? 'animate-pulse' : ''}`} />
            {quickLoading ? 'Scanning...' : 'Quick Scan'}
          </button>

          {!streaming ? (
            <button
              onClick={handleStartDeepStream}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Run 7-Agent Analysis
            </button>
          ) : (
            <button
              onClick={handleStopStream}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 transition"
            >
              <Square className="w-3.5 h-3.5" />
              Stop Stream
            </button>
          )}
        </div>
      </div>

      {/* Price Chart */}
      <PriceChart bars={bars} symbol={symbol} loading={chartLoading} />

      {/* Error Banner */}
      {streamError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300 flex items-center justify-between gap-3">
          <span>{streamError}</span>
          <button
            onClick={onOpenSettings}
            className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white font-medium shrink-0"
          >
            Check AI Key
          </button>
        </div>
      )}

      {/* Quick Scan Result */}
      {quickResult && (
        <div className="rounded-xl border border-amber-500/25 bg-[#0c1017] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-2.5">
              <Zap className="w-4 h-4 text-amber-400" />
              <span className="text-sm font-semibold text-white">Quick AI Verdict</span>
              <span
                className={`text-xs font-mono px-2.5 py-0.5 rounded-full border ${verdictBadge(
                  quickResult.verdict
                )}`}
              >
                {safeText(quickResult.verdict, 'HOLD')} · {safeNum(quickResult.confidence) ?? 0}%
              </span>
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              {safeText(quickResult.elapsed_ms, '0')} ms · {activeProvider || 'LLM'}
            </span>
          </div>
          {quickResult.error ? (
            <p className="text-xs text-rose-400">{safeText(quickResult.error)}</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3">
              <ul className="md:col-span-2 space-y-1.5 text-xs text-slate-300">
                {(Array.isArray(quickResult.reasons) ? quickResult.reasons : []).map((r, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-amber-400 mt-0.5">•</span>
                    <span>{safeText(r)}</span>
                  </li>
                ))}
              </ul>
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3 text-xs font-mono space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-400">Entry</span>
                  <span className="text-white">
                    {safeNum(quickResult.entry) !== null ? `₹${formatInr(quickResult.entry, 2)}` : '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Stop Loss</span>
                  <span className="text-rose-400">
                    {safeNum(quickResult.sl) !== null ? `₹${formatInr(quickResult.sl, 2)}` : '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Target</span>
                  <span className="text-emerald-400">
                    {safeNum(quickResult.target) !== null ? `₹${formatInr(quickResult.target, 2)}` : '—'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Multi-Agent Streaming Panel */}
      {(streaming || analysts.length > 0 || synthesisText || fullReport) && (
        <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
            <div className="flex items-center gap-2.5">
              <BrainCircuit className="w-4 h-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-white">7-Analyst Multi-Agent Pipeline</h2>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
                {String(phase).toUpperCase()}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {streaming && streamId && (
                <form onSubmit={handleSendHint} className="flex items-center gap-2">
                  <input
                    value={hintInput}
                    onChange={(e) => setHintInput(e.target.value)}
                    placeholder="Inject live hint (e.g. focus on Q3 margins)..."
                    className="w-64 px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/50"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 text-xs font-medium transition"
                  >
                    Inject
                  </button>
                </form>
              )}
              {!streaming && (
                <button
                  type="button"
                  onClick={handleClearAnalysis}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-[11px] text-slate-400 hover:text-white transition"
                >
                  <RotateCcw className="w-3 h-3" />
                  Clear
                </button>
              )}
            </div>
          </div>

          {hintsAcked.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {hintsAcked.map((h, i) => (
                <span key={i} className="text-[11px] px-2.5 py-1 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  Hint injected: {safeText(h)}
                </span>
              ))}
            </div>
          )}

          {/* Analyst Cards Grid */}
          {analysts.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {analysts.map((a, idx) => (
                <div
                  key={safeText(a?.name, `analyst-${idx}`)}
                  className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white truncate">{safeText(a?.name)}</span>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${verdictBadge(
                        a?.verdict
                      )}`}
                    >
                      {safeText(a?.verdict)} {safeNum(a?.confidence) !== null ? `${a.confidence}%` : ''}
                    </span>
                  </div>
                  {a?.error ? (
                    <p className="text-[11px] text-rose-400">{safeText(a.error)}</p>
                  ) : (
                    <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-3">
                      {safeText(
                        a?.summary || (Array.isArray(a?.key_points) ? a.key_points.join(' • ') : null),
                        'Signal recorded'
                      )}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Synthesis & Report */}
          {(synthesisText || fullReport) && (
            <div className="rounded-xl border border-emerald-500/20 bg-[#080b11] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 mb-2">
                <Bot className="w-4 h-4" />
                Fund Manager Synthesis & Research Report
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs text-slate-200 leading-relaxed max-h-[420px] overflow-y-auto">
                {safeText(fullReport || synthesisText, '')}
              </pre>
            </div>
          )}

          {/* Post-Analysis Follow-Up */}
          {phase === 'done' && (
            <div className="border-t border-white/[0.06] pt-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                <MessageSquare className="w-3.5 h-3.5 text-cyan-400" />
                Ask Follow-up Questions on {symbol}
              </div>

              {followupHistory.length > 0 && (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {followupHistory.map((m, idx) => (
                    <div
                      key={idx}
                      className={`rounded-lg px-3 py-2 text-xs ${
                        m?.role === 'user'
                          ? 'bg-cyan-500/10 border border-cyan-500/20 text-cyan-100 ml-8'
                          : 'bg-white/[0.03] border border-white/[0.06] text-slate-200 mr-8'
                      }`}
                    >
                      <div className="whitespace-pre-wrap leading-relaxed">{safeText(m?.content, '')}</div>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleFollowup} className="flex gap-2">
                <input
                  value={followupQ}
                  onChange={(e) => setFollowupQ(e.target.value)}
                  placeholder={`Ask about ${symbol}'s risks, valuation, or entry triggers...`}
                  className="flex-1 px-3 py-2 rounded-lg bg-white/[0.04] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/50"
                />
                <button
                  type="submit"
                  disabled={followupLoading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white transition disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {followupLoading ? 'Thinking...' : 'Ask'}
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
