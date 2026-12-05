import React, { useMemo, useState } from 'react';
import { formatInr, safeNum } from '../utils/persist';

export default function PriceChart({ bars = [], symbol, loading }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const [showEma, setShowEma] = useState(true);

  const cleanBars = useMemo(() => {
    if (!Array.isArray(bars)) return [];
    return bars
      .map((b) => {
        const close = safeNum(b?.close);
        const open = safeNum(b?.open) ?? close;
        const high = safeNum(b?.high) ?? close;
        const low = safeNum(b?.low) ?? close;
        if (close === null || open === null || high === null || low === null) return null;
        return {
          ...b,
          date: String(b?.date || ''),
          open,
          high,
          low,
          close,
          rsi: safeNum(b?.rsi),
          ema20: safeNum(b?.ema20),
          ema50: safeNum(b?.ema50),
        };
      })
      .filter(Boolean);
  }, [bars]);

  const metrics = useMemo(() => {
    if (cleanBars.length < 2) return null;
    const closes = cleanBars.map((b) => b.close);
    const highs = cleanBars.map((b) => b.high);
    const lows = cleanBars.map((b) => b.low);
    const minP = Math.min(...lows);
    const maxP = Math.max(...highs);
    const rangeP = maxP - minP || 1;

    const first = closes[0];
    const last = closes[closes.length - 1];
    const changePct = ((last - first) / (first || 1)) * 100;
    const isPositive = changePct >= 0;

    return { minP, maxP, rangeP, first, last, changePct, isPositive };
  }, [cleanBars]);

  if (loading && !cleanBars.length) {
    return (
      <div className="h-72 rounded-xl border border-white/[0.07] bg-[#0c1017] p-5 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-400">
          <span className="h-4 w-4 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin" />
          Loading {symbol} historical candles...
        </div>
      </div>
    );
  }

  if (!metrics || !cleanBars.length) {
    return (
      <div className="h-72 rounded-xl border border-white/[0.07] bg-[#0c1017] p-5 flex items-center justify-center text-sm text-slate-500">
        No OHLCV price history available for {symbol}.
      </div>
    );
  }

  const width = 820;
  const priceHeight = 200;
  const rsiHeight = 52;
  const padL = 12;
  const padR = 58;
  const padT = 14;
  const padB = 10;
  const plotW = width - padL - padR;

  const xAt = (i) => padL + (i / Math.max(cleanBars.length - 1, 1)) * plotW;
  const yAt = (p) => padT + (1 - (p - metrics.minP) / metrics.rangeP) * (priceHeight - padT - padB);
  const yRsi = (r) => priceHeight + 14 + (1 - Math.min(Math.max(r, 0), 100) / 100) * (rsiHeight - 10);

  const linePath = cleanBars
    .map((b, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(b.close).toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${xAt(cleanBars.length - 1).toFixed(1)} ${priceHeight - padB} L ${xAt(0).toFixed(1)} ${priceHeight - padB} Z`;

  const ema20Path = cleanBars
    .map((b, i) => (b.ema20 != null ? `${i === 0 || cleanBars[i - 1].ema20 == null ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(b.ema20).toFixed(1)}` : ''))
    .filter(Boolean)
    .join(' ');

  const ema50Path = cleanBars
    .map((b, i) => (b.ema50 != null ? `${i === 0 || cleanBars[i - 1].ema50 == null ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(b.ema50).toFixed(1)}` : ''))
    .filter(Boolean)
    .join(' ');

  const rsiPath = cleanBars
    .map((b, i) => (b.rsi != null ? `${i === 0 || cleanBars[i - 1].rsi == null ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yRsi(b.rsi).toFixed(1)}` : ''))
    .filter(Boolean)
    .join(' ');

  const safeHover = hoverIdx !== null && cleanBars[hoverIdx] ? hoverIdx : null;
  const activeBar = safeHover !== null ? cleanBars[safeHover] : cleanBars[cleanBars.length - 1];
  const strokeColor = metrics.isPositive ? '#10b981' : '#f43f5e';
  const gridLevels = [0, 0.25, 0.5, 0.75, 1].map((t) => metrics.minP + t * metrics.rangeP);

  return (
    <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-4 text-xs font-mono">
          <span className="text-slate-400">{activeBar.date}</span>
          <span>
            O <span className="text-slate-200">{formatInr(activeBar.open, 2)}</span>
          </span>
          <span>
            H <span className="text-emerald-400">{formatInr(activeBar.high, 2)}</span>
          </span>
          <span>
            L <span className="text-rose-400">{formatInr(activeBar.low, 2)}</span>
          </span>
          <span>
            C <span className="text-white font-semibold">{formatInr(activeBar.close, 2)}</span>
          </span>
          {activeBar.rsi != null && (
            <span className="text-cyan-400">RSI {activeBar.rsi.toFixed(1)}</span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowEma((v) => !v)}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition ${
              showEma
                ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
                : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200'
            }`}
          >
            EMA 20 / 50
          </button>
          <span
            className={`text-xs font-mono px-2 py-0.5 rounded ${
              metrics.isPositive ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'
            }`}
          >
            {metrics.changePct >= 0 ? '+' : ''}
            {metrics.changePct.toFixed(2)}% ({cleanBars.length}d)
          </span>
        </div>
      </div>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${priceHeight + rsiHeight + 16}`}
          className="w-full h-auto overflow-visible select-none"
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * width;
            const idx = Math.round(((relX - padL) / plotW) * (cleanBars.length - 1));
            if (idx >= 0 && idx < cleanBars.length) setHoverIdx(idx);
          }}
        >
          <defs>
            <linearGradient id="priceAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid + Right Price Labels */}
          {gridLevels.map((lvl, i) => {
            const y = yAt(lvl);
            return (
              <g key={i}>
                <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="rgba(255,255,255,0.05)" strokeDasharray="3 3" />
                <text x={width - padR + 6} y={y + 3} fill="#64748b" fontSize="10" fontFamily="JetBrains Mono">
                  {lvl.toFixed(0)}
                </text>
              </g>
            );
          })}

          {/* Area + Price Line */}
          <path d={areaPath} fill="url(#priceAreaGrad)" />
          <path d={linePath} fill="none" stroke={strokeColor} strokeWidth="2" strokeLinejoin="round" />

          {/* EMAs */}
          {showEma && ema20Path && (
            <path d={ema20Path} fill="none" stroke="#38bdf8" strokeWidth="1.25" strokeOpacity="0.85" />
          )}
          {showEma && ema50Path && (
            <path d={ema50Path} fill="none" stroke="#f59e0b" strokeWidth="1.25" strokeOpacity="0.8" />
          )}

          {/* RSI Sub-panel */}
          <line x1={padL} y1={priceHeight + 8} x2={width - padR} y2={priceHeight + 8} stroke="rgba(255,255,255,0.08)" />
          <line x1={padL} y1={yRsi(70)} x2={width - padR} y2={yRsi(70)} stroke="rgba(244,63,94,0.25)" strokeDasharray="2 3" />
          <line x1={padL} y1={yRsi(30)} x2={width - padR} y2={yRsi(30)} stroke="rgba(16,185,129,0.25)" strokeDasharray="2 3" />
          {rsiPath && <path d={rsiPath} fill="none" stroke="#a78bfa" strokeWidth="1.4" />}
          <text x={width - padR + 6} y={yRsi(70) + 3} fill="#64748b" fontSize="9" fontFamily="JetBrains Mono">
            RSI 70
          </text>
          <text x={width - padR + 6} y={yRsi(30) + 3} fill="#64748b" fontSize="9" fontFamily="JetBrains Mono">
            RSI 30
          </text>

          {/* Crosshair */}
          {safeHover !== null && cleanBars[safeHover] && (
            <g>
              <line
                x1={xAt(safeHover)}
                y1={padT}
                x2={xAt(safeHover)}
                y2={priceHeight + rsiHeight + 10}
                stroke="rgba(255,255,255,0.22)"
                strokeDasharray="3 3"
              />
              <circle
                cx={xAt(safeHover)}
                cy={yAt(cleanBars[safeHover].close)}
                r="4"
                fill={strokeColor}
                stroke="#07090d"
                strokeWidth="2"
              />
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}
