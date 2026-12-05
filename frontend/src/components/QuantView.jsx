import React, { useEffect, useState } from 'react';
import { Calculator, Layers, Radar, RefreshCw, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';
import { formatInr, safeNum, safeText, usePersistentState } from '../utils/persist';

export default function QuantView({ symbol }) {
  const [cache, setCache] = usePersistentState(`vt.quant.cache.${symbol}`, {
    fund: null,
    dcf: null,
    mtf: null,
    sentiment: null,
  });
  const [growthOverride, setGrowthOverride] = usePersistentState(`vt.quant.growth.${symbol}`, '');
  const [waccOverride, setWaccOverride] = usePersistentState(`vt.quant.wacc.${symbol}`, '');
  const [loading, setLoading] = useState(!cache?.fund && !cache?.dcf);

  const loadQuant = async (g = null, w = null) => {
    setLoading(true);
    const [fRes, dRes, mRes, sRes] = await Promise.allSettled([
      api.fundamentals(symbol),
      api.dcf(symbol, g, w),
      api.mtf(symbol),
      api.sentiment(symbol),
    ]);
    setCache((prev) => ({
      fund: fRes.status === 'fulfilled' && fRes.value ? fRes.value : prev?.fund || null,
      dcf: dRes.status === 'fulfilled' && dRes.value ? dRes.value : prev?.dcf || null,
      mtf: mRes.status === 'fulfilled' && mRes.value ? mRes.value : prev?.mtf || null,
      sentiment: sRes.status === 'fulfilled' && sRes.value ? sRes.value : prev?.sentiment || null,
    }));
    setLoading(false);
  };

  useEffect(() => {
    const g = growthOverride ? Number(growthOverride) : null;
    const w = waccOverride ? Number(waccOverride) : null;
    loadQuant(Number.isFinite(g) ? g : null, Number.isFinite(w) ? w : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol]);

  const recalcDcf = (e) => {
    e.preventDefault();
    const g = growthOverride ? Number(growthOverride) : null;
    const w = waccOverride ? Number(waccOverride) : null;
    loadQuant(Number.isFinite(g) ? g : null, Number.isFinite(w) ? w : null);
  };

  const fund = cache?.fund || null;
  const dcf = cache?.dcf || null;
  const mtf = cache?.mtf || null;
  const sentiment = cache?.sentiment || null;

  const metricEntries =
    fund?.metrics && typeof fund.metrics === 'object' ? Object.values(fund.metrics) : [];

  const fundScoreNum = safeNum(fund?.overall_score ?? fund?.total_score ?? fund?.score);
  const fundLabel = safeText(fund?.signal || fund?.rating || fund?.verdict, 'NEUTRAL');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Quant & Intrinsic Valuation — {symbol}</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            India fundamentals rubric, 2-stage DCF intrinsic value, multi-timeframe confluence, and sentiment pipeline
          </p>
        </div>
        <button
          onClick={() => loadQuant(growthOverride ? Number(growthOverride) : null, waccOverride ? Number(waccOverride) : null)}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 text-slate-200 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Recompute
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Fundamentals Scorecard */}
        <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-semibold text-white">India Fundamentals Scorecard</h2>
            </div>
            {fund && (
              <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                {fundLabel}
                {fundScoreNum !== null
                  ? ` · ${fundScoreNum >= 0 ? '+' : ''}${fundScoreNum.toFixed(2)}`
                  : ''}
              </span>
            )}
          </div>

          {!fund || fund.error ? (
            <div className="text-xs text-slate-500 py-6 text-center">
              {fund?.error
                ? safeText(fund.error)
                : loading
                ? 'Scoring fundamentals...'
                : 'Fundamental scorecard unavailable for this ticker.'}
            </div>
          ) : metricEntries.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {metricEntries.map((m, idx) => {
                const status = safeText(m?.threshold_met, 'NEUTRAL');
                const cls =
                  status === 'BULLISH'
                    ? 'text-emerald-400'
                    : status === 'BEARISH'
                    ? 'text-rose-400'
                    : 'text-amber-400';
                return (
                  <div
                    key={safeText(m?.metric, `m-${idx}`)}
                    className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400 truncate">{safeText(m?.metric)}</span>
                      <span className={`text-[10px] font-mono ${cls}`}>{status}</span>
                    </div>
                    <div className="text-base font-mono font-semibold text-white">
                      {safeText(m?.label, safeNum(m?.value) !== null ? String(m.value) : '—')}
                    </div>
                    {m?.detail && <div className="text-[10px] text-slate-500 truncate">{safeText(m.detail)}</div>}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-xs text-slate-400">
              Scorecard loaded ({fundLabel}).
            </div>
          )}
        </div>

        {/* Multi-Timeframe Confluence */}
        <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-white">Multi-Timeframe Confluence</h2>
            </div>
            {mtf && (
              <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                {safeText(mtf.confluence)} · {safeText(mtf.alignment)}
              </span>
            )}
          </div>

          {!mtf || mtf.error ? (
            <div className="text-xs text-slate-500 py-6 text-center">
              {mtf?.error
                ? safeText(mtf.error)
                : loading
                ? 'Analyzing Weekly / Daily / Hourly...'
                : 'MTF analysis unavailable.'}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-white/[0.06]">
                      <th className="pb-2">Timeframe</th>
                      <th className="pb-2">Verdict</th>
                      <th className="pb-2 text-right">RSI</th>
                      <th className="pb-2">MACD</th>
                      <th className="pb-2">EMA Trend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04]">
                    {(Array.isArray(mtf.signals) ? mtf.signals : []).map((s, idx) => (
                      <tr key={safeText(s?.timeframe, `tf-${idx}`)}>
                        <td className="py-2 font-medium text-white">{safeText(s?.timeframe)}</td>
                        <td className="py-2 font-mono">
                          <span
                            className={
                              s?.verdict === 'BULLISH'
                                ? 'text-emerald-400'
                                : s?.verdict === 'BEARISH'
                                ? 'text-rose-400'
                                : 'text-amber-400'
                            }
                          >
                            {safeText(s?.verdict)}
                          </span>
                        </td>
                        <td className="py-2 text-right font-mono text-slate-300">
                          {(safeNum(s?.rsi) ?? 0).toFixed(0)}
                        </td>
                        <td className="py-2 font-mono text-slate-300">{safeText(s?.macd_signal)}</td>
                        <td className="py-2 font-mono text-slate-300">{safeText(s?.ema_trend)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {mtf.recommendation && (
                <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3 text-xs text-slate-300">
                  {safeText(mtf.recommendation)}
                </div>
              )}
            </div>
          )}
        </div>

        {/* DCF Valuation */}
        <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-amber-400" />
              <h2 className="text-sm font-semibold text-white">2-Stage DCF Valuation</h2>
            </div>
            <form onSubmit={recalcDcf} className="flex items-center gap-2 text-xs">
              <input
                type="number"
                step="0.5"
                value={growthOverride}
                onChange={(e) => setGrowthOverride(e.target.value)}
                placeholder="Growth %"
                className="w-20 px-2 py-1 rounded bg-white/[0.04] border border-white/10 font-mono text-white placeholder:text-slate-500"
              />
              <input
                type="number"
                step="0.5"
                value={waccOverride}
                onChange={(e) => setWaccOverride(e.target.value)}
                placeholder="WACC %"
                className="w-20 px-2 py-1 rounded bg-white/[0.04] border border-white/10 font-mono text-white placeholder:text-slate-500"
              />
              <button
                type="submit"
                className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-medium"
              >
                Apply
              </button>
            </form>
          </div>

          {!dcf || dcf.error ? (
            <div className="text-xs text-slate-500 py-6 text-center">
              {dcf?.error ? safeText(dcf.error) : loading ? 'Computing DCF model...' : 'DCF data unavailable.'}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
                <div className="text-slate-400">Intrinsic Value</div>
                <div className="text-lg font-mono font-semibold text-emerald-400 mt-1">
                  ₹{formatInr(dcf.intrinsic_value ?? dcf.fair_value, 0)}
                </div>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
                <div className="text-slate-400">Current Price</div>
                <div className="text-lg font-mono font-semibold text-white mt-1">
                  ₹{formatInr(dcf.current_price, 0)}
                </div>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
                <div className="text-slate-400">Margin of Safety</div>
                <div
                  className={`text-lg font-mono font-semibold mt-1 ${
                    (safeNum(dcf.margin_of_safety) ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {(safeNum(dcf.margin_of_safety) ?? 0).toFixed(1)}%
                </div>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
                <div className="text-slate-400">WACC / Growth</div>
                <div className="text-sm font-mono font-semibold text-cyan-300 mt-1.5">
                  {(safeNum(dcf.wacc) ?? 0).toFixed(1)}% / {(safeNum(dcf.growth_rate) ?? 0).toFixed(1)}%
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sentiment Breakdown */}
        <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Radar className="w-4 h-4 text-purple-400" />
              <h2 className="text-sm font-semibold text-white">India Sentiment Pipeline</h2>
            </div>
            {sentiment && (
              <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30">
                {safeText(sentiment.overall_signal)} · {safeNum(sentiment.confidence) ?? 0}%
              </span>
            )}
          </div>

          {!sentiment || sentiment.error ? (
            <div className="text-xs text-slate-500 py-6 text-center">
              {sentiment?.error
                ? safeText(sentiment.error)
                : loading
                ? 'Aggregating sentiment...'
                : 'Sentiment data unavailable.'}
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="text-slate-300">
                <span className="text-slate-500">Key driver: </span>
                {safeText(sentiment.key_driver)}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {Object.entries(sentiment.breakdown || {}).map(([comp, verdict]) => {
                  const vStr = safeText(verdict);
                  return (
                    <div
                      key={comp}
                      className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2"
                    >
                      <span className="capitalize text-slate-300">{comp.replace(/_/g, ' ')}</span>
                      <span
                        className={`font-mono font-medium ${
                          vStr === 'BULLISH'
                            ? 'text-emerald-400'
                            : vStr === 'BEARISH'
                            ? 'text-rose-400'
                            : 'text-amber-400'
                        }`}
                      >
                        {vStr}
                      </span>
                    </div>
                  );
                })}
              </div>
              {Array.isArray(sentiment.sources) && sentiment.sources.length > 0 && (
                <ul className="space-y-1 text-[11px] text-slate-400 pt-1">
                  {sentiment.sources.map((src, i) => (
                    <li key={i}>• {safeText(src)}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
