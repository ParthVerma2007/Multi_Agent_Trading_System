import React, { useEffect, useState } from 'react';
import { BarChart3, RefreshCw, ScanSearch } from 'lucide-react';
import { api } from '../api/client';
import { formatInr, safeNum, safeText, usePersistentState } from '../utils/persist';

export default function OptionsView({ symbol }) {
  const targetSym = symbol || 'NIFTY';

  const [cache, setCache] = usePersistentState(`vt.options.cache.${targetSym}`, {
    gex: null,
    smile: null,
    oi: null,
  });
  const [scan, setScan] = usePersistentState('vt.options.lastScan', null);
  const [loading, setLoading] = useState(!cache?.gex && !cache?.oi);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');

  const loadDerivatives = async () => {
    setLoading(true);
    const [gRes, sRes, oRes] = await Promise.allSettled([
      api.gex(targetSym),
      api.ivSmile(targetSym),
      api.oiProfile(targetSym),
    ]);
    setCache((prev) => ({
      gex: gRes.status === 'fulfilled' && gRes.value ? gRes.value : prev?.gex || null,
      smile: sRes.status === 'fulfilled' && sRes.value ? sRes.value : prev?.smile || null,
      oi: oRes.status === 'fulfilled' && oRes.value ? oRes.value : prev?.oi || null,
    }));
    setLoading(false);
  };

  useEffect(() => {
    loadDerivatives();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetSym]);

  const handleScan = async () => {
    setScanning(true);
    setScanError('');
    try {
      const res = await api.scanOptions(true);
      setScan(res);
    } catch (err) {
      setScanError(err.message || 'Scan failed');
    } finally {
      setScanning(false);
    }
  };

  const gex = cache?.gex || null;
  const smile = cache?.smile || null;
  const oi = cache?.oi || null;

  const smileRows = Array.isArray(smile?.rows) ? smile.rows : [];
  const oiChain = (Array.isArray(oi?.chain) ? oi.chain : []).slice(0, 14);
  const maxOi = Math.max(
    1,
    ...oiChain.map((r) => Math.max(safeNum(r?.ce_oi) ?? 0, safeNum(r?.pe_oi) ?? 0))
  );

  const supportLevel = oi?.max_put_oi_strike ?? oi?.support;
  const resistanceLevel = oi?.max_call_oi_strike ?? oi?.resistance;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Options & Derivatives — {targetSym}</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Dealer Gamma Exposure (GEX), Implied Volatility Smile, Open Interest walls, and live F&O scanner
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={handleScan}
            disabled={scanning}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 transition"
          >
            <ScanSearch className={`w-3.5 h-3.5 ${scanning ? 'animate-pulse' : ''}`} />
            {scanning ? 'Scanning F&O...' : 'Quick F&O Scan'}
          </button>
          <button
            onClick={loadDerivatives}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 text-slate-200 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {scanError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {scanError}
        </div>
      )}

      {/* GEX Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-4">
          <div className="text-xs text-slate-400">Gamma Regime</div>
          <div className="text-lg font-mono font-semibold text-cyan-400 mt-1">
            {safeText(gex?.regime, 'UNAVAILABLE')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {gex?.regime === 'POSITIVE'
              ? 'Mean-reverting / Pinning'
              : gex?.regime === 'NEGATIVE'
              ? 'Trending / Breakout'
              : 'Requires live NSE chain'}
          </div>
        </div>
        <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-4">
          <div className="text-xs text-slate-400">Zero-Gamma Flip</div>
          <div className="text-lg font-mono font-semibold text-white mt-1">
            {safeNum(gex?.flip_point) !== null ? formatInr(gex.flip_point, 0) : '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Dealer hedging flip level</div>
        </div>
        <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-4">
          <div className="text-xs text-slate-400">Put-Call Ratio (OI)</div>
          <div className="text-lg font-mono font-semibold text-emerald-400 mt-1">
            {safeNum(oi?.pcr) !== null ? Number(oi.pcr).toFixed(2) : '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">PCR &gt; 1.2 bullish support</div>
        </div>
        <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-4">
          <div className="text-xs text-slate-400">Support / Resistance</div>
          <div className="text-base font-mono font-semibold text-white mt-1">
            <span className="text-emerald-400">
              {safeNum(supportLevel) !== null ? formatInr(supportLevel, 0) : '—'}
            </span>
            <span className="text-slate-500"> / </span>
            <span className="text-rose-400">
              {safeNum(resistanceLevel) !== null ? formatInr(resistanceLevel, 0) : '—'}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Max Put OI / Max Call OI</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* OI Profile */}
        <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-semibold text-white">Open Interest Walls (CE vs PE)</h2>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              <span className="text-rose-400">■ Call OI</span> · <span className="text-emerald-400">■ Put OI</span>
            </span>
          </div>

          {oiChain.length === 0 ? (
            <div className="text-xs text-slate-500 py-8 text-center">
              {oi?.error ? safeText(oi.error) : 'Options chain unavailable (NSE rate limit or outside market hours).'}
            </div>
          ) : (
            <div className="space-y-2">
              {oiChain.map((row, idx) => (
                <div
                  key={`${safeText(row?.strike, idx)}`}
                  className="grid grid-cols-12 items-center gap-2 text-[11px] font-mono"
                >
                  <span className="col-span-2 text-slate-300">{safeText(row?.strike)}</span>
                  <div className="col-span-5 flex items-center gap-1.5">
                    <div className="flex-1 bg-white/[0.04] h-2 rounded overflow-hidden">
                      <div
                        className="h-full bg-rose-500/75"
                        style={{ width: `${((safeNum(row?.ce_oi) ?? 0) / maxOi) * 100}%` }}
                      />
                    </div>
                  </div>
                  <div className="col-span-5 flex items-center gap-1.5">
                    <div className="flex-1 bg-white/[0.04] h-2 rounded overflow-hidden">
                      <div
                        className="h-full bg-emerald-500/75"
                        style={{ width: `${((safeNum(row?.pe_oi) ?? 0) / maxOi) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* IV Smile Table / Curve */}
        <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Implied Volatility (IV) Skew Across Strikes</h2>
          {smileRows.length === 0 ? (
            <div className="text-xs text-slate-500 py-8 text-center">
              {smile?.error ? safeText(smile.error) : `IV smile data unavailable for ${targetSym}.`}
            </div>
          ) : (
            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              <table className="w-full text-xs font-mono">
                <thead>
                  <tr className="text-left text-slate-500 border-b border-white/[0.06]">
                    <th className="pb-2">Strike</th>
                    <th className="pb-2 text-right">Call IV %</th>
                    <th className="pb-2 text-right">Put IV %</th>
                    <th className="pb-2 text-right">Skew</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {smileRows.slice(0, 15).map((r, i) => {
                    const ce = safeNum(r?.ce_iv ?? r?.call_iv) ?? 0;
                    const pe = safeNum(r?.pe_iv ?? r?.put_iv) ?? 0;
                    const skew = pe - ce;
                    return (
                      <tr key={i}>
                        <td className="py-1.5 text-white">{safeText(r?.strike)}</td>
                        <td className="py-1.5 text-right text-slate-300">{ce ? ce.toFixed(1) : '—'}</td>
                        <td className="py-1.5 text-right text-slate-300">{pe ? pe.toFixed(1) : '—'}</td>
                        <td className={`py-1.5 text-right ${skew >= 0 ? 'text-amber-400' : 'text-cyan-400'}`}>
                          {ce && pe ? `${skew >= 0 ? '+' : ''}${skew.toFixed(1)}` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Scanner Results */}
      {scan && (
        <div className="rounded-xl border border-white/[0.07] bg-[#0c1017] p-5 space-y-2">
          <h2 className="text-sm font-semibold text-white">Options Scanner Summary</h2>
          <pre className="text-xs text-slate-300 whitespace-pre-wrap font-sans leading-relaxed">
            {safeText(scan.summary, JSON.stringify(scan, null, 2))}
          </pre>
        </div>
      )}
    </div>
  );
}
