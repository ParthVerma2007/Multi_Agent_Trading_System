import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  Calendar,
  Globe,
  RefreshCw,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { api } from '../api/client';
import { formatInr, safeNum, safeText, usePersistentState } from '../utils/persist';

function StatCard({ title, value, sub, tone = 'neutral', icon: Icon, onClick }) {
  const toneCls =
    tone === 'positive'
      ? 'text-emerald-400'
      : tone === 'negative'
      ? 'text-rose-400'
      : tone === 'accent'
      ? 'text-cyan-400'
      : 'text-slate-100';

  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`text-left rounded-xl border border-white/[0.07] bg-[#0c1017] p-4 hover:border-white/[0.14] transition ${
        onClick ? 'cursor-pointer hover:bg-white/[0.02]' : ''
      }`}
    >
      <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
        <span>{title}</span>
        {Icon && <Icon className="w-3.5 h-3.5 text-slate-500" />}
      </div>
      <div className={`text-xl font-mono font-semibold ${toneCls}`}>{safeText(value)}</div>
      {sub && <div className="text-[11px] text-slate-500 mt-1 truncate">{safeText(sub)}</div>}
    </Wrapper>
  );
}

function extractIndex(entry, fallbackChg = null) {
  if (entry && typeof entry === 'object') {
    return {
      ltp: safeNum(entry.ltp ?? entry.last_price),
      chgPct: safeNum(entry.change_pct ?? fallbackChg),
      chg: safeNum(entry.change),
    };
  }
  return {
    ltp: safeNum(entry),
    chgPct: safeNum(fallbackChg),
    chg: null,
  };
}

export default function OverviewView({ onSelectSymbol }) {
  const [cache, setCache] = usePersistentState('vt.overview.cache', {
    brief: null,
    macro: null,
    patterns: [],
    activeStocks: [],
    deals: [],
  });
  const [loading, setLoading] = useState(!cache?.brief);
  const [error, setError] = useState('');

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [briefRes, macroRes, patRes, activeRes, dealsRes] = await Promise.allSettled([
        api.morningBrief(),
        api.macro(),
        api.patterns(),
        api.mostActive('volume', 10),
        api.deals(null, 5),
      ]);

      setCache((prev) => ({
        brief: briefRes.status === 'fulfilled' && briefRes.value ? briefRes.value : prev?.brief || null,
        macro: macroRes.status === 'fulfilled' && macroRes.value ? macroRes.value : prev?.macro || null,
        patterns:
          patRes.status === 'fulfilled' && Array.isArray(patRes.value)
            ? patRes.value
            : prev?.patterns || [],
        activeStocks:
          activeRes.status === 'fulfilled' && Array.isArray(activeRes.value)
            ? activeRes.value
            : prev?.activeStocks || [],
        deals:
          dealsRes.status === 'fulfilled' && Array.isArray(dealsRes.value)
            ? dealsRes.value
            : prev?.deals || [],
      }));

      if (briefRes.status === 'rejected' && macroRes.status === 'rejected') {
        setError(briefRes.reason?.message || 'Unable to reach market intelligence API');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const brief = cache?.brief || {};
  const macro = cache?.macro || {};
  const patterns = Array.isArray(cache?.patterns) ? cache.patterns : [];
  const activeStocks = Array.isArray(cache?.activeStocks) ? cache.activeStocks : [];
  const deals = Array.isArray(cache?.deals) ? cache.deals : [];

  const snap = brief?.market_snapshot || {};
  const flows = brief?.institutional_flows || {};
  const news = Array.isArray(brief?.top_news) ? brief.top_news : [];
  const events = Array.isArray(brief?.upcoming_events) ? brief.upcoming_events : [];

  const nifty = extractIndex(snap.nifty, snap.nifty_chg);
  const banknifty = extractIndex(snap.banknifty, snap.banknifty_chg);
  const vix = extractIndex(snap.vix ?? snap.india_vix);
  const gift = extractIndex(snap.gift_nifty);

  const fii5d = safeNum(flows.fii_5d_net ?? flows.fii_5d);
  const dii5d = safeNum(flows.dii_5d_net ?? flows.dii_5d);
  const fiiToday = safeNum(flows.fii_net_today ?? flows.fii_net);

  const macroRows = [
    ['USD / INR', macro?.usdinr, macro?.usdinr_change, '₹'],
    ['Brent Crude', macro?.crude_oil ?? macro?.crude, macro?.crude_change, '$'],
    ['Gold Spot', macro?.gold, macro?.gold_change, '$'],
    ['US 10Y Yield', macro?.us_10y ?? macro?.us10y, macro?.us_10y_change, '', '%'],
    ['Dollar Index (DXY)', macro?.dxy, macro?.dxy_change, ''],
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-white">Indian Market Pulse</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Live NSE indices, institutional FII/DII flows, macro linkages, and India seasonal patterns
          </p>
        </div>
        <button
          onClick={loadAll}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 text-slate-200 transition disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Feed
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Top Index Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatCard
          title="NIFTY 50"
          onClick={() => onSelectSymbol?.('NIFTY')}
          value={nifty.ltp !== null ? formatInr(nifty.ltp, 1) : '—'}
          sub={
            nifty.chgPct !== null
              ? `${nifty.chgPct >= 0 ? '+' : ''}${nifty.chgPct.toFixed(2)}% today`
              : 'Index level'
          }
          tone={nifty.chgPct > 0 ? 'positive' : nifty.chgPct < 0 ? 'negative' : 'neutral'}
          icon={TrendingUp}
        />
        <StatCard
          title="BANK NIFTY"
          onClick={() => onSelectSymbol?.('BANKNIFTY')}
          value={banknifty.ltp !== null ? formatInr(banknifty.ltp, 1) : '—'}
          sub={
            banknifty.chgPct !== null
              ? `${banknifty.chgPct >= 0 ? '+' : ''}${banknifty.chgPct.toFixed(2)}% today`
              : 'Banking index'
          }
          tone={banknifty.chgPct > 0 ? 'positive' : banknifty.chgPct < 0 ? 'negative' : 'neutral'}
          icon={Activity}
        />
        <StatCard
          title="INDIA VIX"
          onClick={() => onSelectSymbol?.('VIX')}
          value={vix.ltp !== null ? vix.ltp.toFixed(2) : '—'}
          sub={
            vix.ltp === null
              ? 'Volatility gauge'
              : vix.ltp > 20
              ? 'Elevated volatility regime'
              : vix.ltp < 13
              ? 'Low-vol complacent regime'
              : 'Normal volatility regime'
          }
          tone={vix.ltp !== null && vix.ltp > 20 ? 'negative' : vix.ltp !== null ? 'accent' : 'neutral'}
          icon={Zap}
        />
        <StatCard
          title="MARKET POSTURE"
          value={safeText(snap.posture, 'NEUTRAL')}
          sub={
            gift.ltp !== null
              ? `GIFT NIFTY: ${formatInr(gift.ltp, 1)}${
                  gift.chgPct !== null ? ` (${gift.chgPct >= 0 ? '+' : ''}${gift.chgPct.toFixed(2)}%)` : ''
                }`
              : safeText(snap.posture_reason, 'Pre-market / Spot bias')
          }
          tone={
            snap.posture === 'BULLISH'
              ? 'positive'
              : snap.posture === 'BEARISH'
              ? 'negative'
              : 'accent'
          }
          icon={Globe}
        />
        <StatCard
          title="FII / DII SIGNAL"
          value={safeText(flows.signal, 'NEUTRAL')}
          sub={
            fiiToday !== null
              ? `FII ${fiiToday >= 0 ? '+' : ''}${fiiToday.toFixed(0)} Cr`
              : 'Institutional flow'
          }
          tone={
            String(flows.signal || '').includes('BULL') || String(flows.signal || '').includes('BUY')
              ? 'positive'
              : String(flows.signal || '').includes('BEAR') || String(flows.signal || '').includes('SELL')
              ? 'negative'
              : 'neutral'
          }
          icon={Activity}
        />
      </div>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left 2 cols: Flows + Most Active + Bulk Deals */}
        <div className="lg:col-span-2 space-y-5">
          {/* Institutional Flows & Macro */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-white">Institutional FII / DII Flows</h2>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white/[0.06] text-slate-300">
                  {safeText(flows.fii_momentum || flows.streak_desc || flows.regime, 'Flow Intel')}
                </span>
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between py-1.5 border-b border-white/[0.05]">
                  <span className="text-slate-400">FII 5-Day Net</span>
                  <span
                    className={`font-mono font-medium ${
                      (fii5d ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {fii5d !== null ? `₹${formatInr(fii5d, 0)} Cr` : '—'}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-white/[0.05]">
                  <span className="text-slate-400">DII 5-Day Net</span>
                  <span
                    className={`font-mono font-medium ${
                      (dii5d ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {dii5d !== null ? `₹${formatInr(dii5d, 0)} Cr` : '—'}
                  </span>
                </div>
                <p className="text-slate-400 text-[11px] leading-relaxed pt-1">
                  {safeText(
                    flows.signal_reason || flows.summary || flows.interpretation,
                    'Institutional flow positioning across cash & F&O segments.'
                  )}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-white">Global Macro Snapshot</h2>
                <Globe className="w-4 h-4 text-slate-500" />
              </div>
              <div className="space-y-2 text-xs">
                {macroRows.map(([label, item, chg, prefix = '', suffix = '']) => {
                  const objVal = item && typeof item === 'object' ? safeNum(item.price ?? item.value) : safeNum(item);
                  const objChg = item && typeof item === 'object' ? safeNum(item.change_pct) : safeNum(chg);
                  return (
                    <div
                      key={label}
                      className="flex items-center justify-between py-1 border-b border-white/[0.05] last:border-0"
                    >
                      <span className="text-slate-400">{label}</span>
                      <span className="font-mono text-slate-200">
                        {objVal !== null ? `${prefix}${objVal.toFixed(2)}${suffix}` : '—'}
                        {objChg !== null && (
                          <span className={`ml-1.5 text-[11px] ${objChg >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            ({objChg >= 0 ? '+' : ''}
                            {objChg.toFixed(2)}%)
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Most Active Stocks */}
          <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-white">Most Active NSE Movers</h2>
              <span className="text-[11px] text-slate-500">Click any symbol to research</span>
            </div>
            {activeStocks.length === 0 ? (
              <div className="text-xs text-slate-500 py-4 text-center">
                NSE live mover data unavailable outside market hours or rate-limited. Use the search bar above to inspect any symbol.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {activeStocks.map((st, idx) => {
                  const chgPct = safeNum(st?.change_pct) ?? 0;
                  const ltpVal = safeNum(st?.ltp) ?? 0;
                  const sym = safeText(st?.symbol, `STK${idx}`);
                  const pos = chgPct >= 0;
                  return (
                    <button
                      key={`${sym}-${idx}`}
                      onClick={() => onSelectSymbol?.(sym)}
                      className="text-left rounded-lg border border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.06] hover:border-cyan-500/40 p-2.5 transition"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-white truncate">{sym}</span>
                        {pos ? (
                          <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        )}
                      </div>
                      <div className="text-xs font-mono text-slate-300 mt-1">
                        ₹{formatInr(ltpVal, 2)}
                      </div>
                      <div className={`text-[11px] font-mono ${pos ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {pos ? '+' : ''}
                        {chgPct.toFixed(2)}%
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bulk & Block Deals */}
          {deals.length > 0 && (
            <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-4">
              <h2 className="text-sm font-semibold text-white mb-3">Recent Institutional Bulk / Block Deals</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-white/[0.06]">
                      <th className="pb-2 font-medium">Symbol</th>
                      <th className="pb-2 font-medium">Client</th>
                      <th className="pb-2 font-medium">Side</th>
                      <th className="pb-2 font-medium text-right">Qty</th>
                      <th className="pb-2 font-medium text-right">Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04]">
                    {deals.slice(0, 6).map((d, i) => {
                      const side = safeText(d?.deal_type || d?.side, 'TRADE');
                      return (
                        <tr key={i} className="hover:bg-white/[0.02]">
                          <td className="py-2 font-semibold text-cyan-300">
                            <button onClick={() => onSelectSymbol?.(safeText(d?.symbol, ''))} className="hover:underline">
                              {safeText(d?.symbol)}
                            </button>
                          </td>
                          <td className="py-2 text-slate-300 max-w-[200px] truncate">
                            {safeText(d?.client_name || d?.client)}
                          </td>
                          <td className="py-2">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                                side.toUpperCase().includes('BUY')
                                  ? 'bg-emerald-500/15 text-emerald-400'
                                  : 'bg-rose-500/15 text-rose-400'
                              }`}
                            >
                              {side}
                            </span>
                          </td>
                          <td className="py-2 text-right font-mono text-slate-300">
                            {formatInr(d?.quantity ?? 0, 0)}
                          </td>
                          <td className="py-2 text-right font-mono text-slate-200">
                            ₹{formatInr(d?.price ?? 0, 2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: India Patterns + News + Events */}
        <div className="space-y-5">
          <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-4">
            <h2 className="text-sm font-semibold text-white mb-3">Active India Market Patterns</h2>
            {patterns.length === 0 ? (
              <p className="text-xs text-slate-500">No seasonal or calendar patterns triggered today.</p>
            ) : (
              <div className="space-y-3">
                {patterns.slice(0, 4).map((p, idx) => (
                  <div key={idx} className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white">{safeText(p?.name)}</span>
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                          p?.impact === 'BULLISH'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : p?.impact === 'BEARISH'
                            ? 'bg-rose-500/15 text-rose-400'
                            : 'bg-amber-500/15 text-amber-400'
                        }`}
                      >
                        {safeText(p?.impact, 'NEUTRAL')} · {safeNum(p?.confidence) ?? 0}%
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
                      {safeText(p?.description, '')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-white">Upcoming Catalysts</h2>
              <Calendar className="w-4 h-4 text-slate-500" />
            </div>
            {events.length === 0 ? (
              <p className="text-xs text-slate-500">No major scheduled macro events in the next 7 days.</p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {events.slice(0, 5).map((ev, i) => (
                  <div key={i} className="flex items-start justify-between gap-2 py-1.5 border-b border-white/[0.05] last:border-0">
                    <div>
                      <div className="font-medium text-slate-200">{safeText(ev?.name || ev?.event || ev?.title)}</div>
                      <div className="text-[11px] text-slate-500">
                        {safeText(ev?.impact || ev?.description || ev?.purpose, '')}
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-cyan-400 shrink-0">{safeText(ev?.date, '')}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-4">
            <h2 className="text-sm font-semibold text-white mb-3">Market Headlines</h2>
            {news.length === 0 ? (
              <p className="text-xs text-slate-500">Headlines unavailable.</p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {news.slice(0, 5).map((n, i) => (
                  <div key={i} className="py-1.5 border-b border-white/[0.05] last:border-0">
                    <div className="text-slate-200 leading-snug">{safeText(n?.title || n?.headline || n)}</div>
                    {n?.source && <div className="text-[10px] text-slate-500 mt-0.5">{safeText(n.source, '')}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
