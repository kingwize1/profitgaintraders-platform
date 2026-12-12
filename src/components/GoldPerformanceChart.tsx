import React, { useState, useMemo } from 'react';
import { cn, formatUsd, formatSignedUsd, formatPct } from '../lib/cn';
import { trackEvent } from '../lib/tracker';

export interface EquityPoint {
  ts: number;
  label: string;
  balance: number;
  price: number;
  lot: number;
}

export interface GoldCandle {
  ts: number;
  label: string;
  o: number;
  h: number;
  l: number;
  c: number;
  legs: number;
  netPnl: number;
}

export interface DailyRow {
  date: string;
  label: string;
  legs: number;
  closeByPairs: number;
  grossProfit: number;
  commission: number;
  netProfit: number;
  endBalance: number;
  dailyReturnPct: number;
}

export interface TelemetryPayload {
  algorithm: string;
  instrument: string;
  sourceMode: string;
  summary: {
    initialDeposit: number;
    dayOneMilestoneEquity: number;
    dayOneMilestoneGrowthPct: number;
    dayOneCloseBalance: number;
    currentBalance: number;
    currentEquity: number;
    totalGrossProfit: number;
    totalCommission: number;
    totalSwap: number;
    netRealizedProfit: number;
    totalGrowthPct: number;
    totalEntries: number;
    totalCloseByPairs: number;
    masterBaseLot: number;
    masterFlipLot: number;
    trailFormula: string;
    sessionWindow: string;
    lastGoldPrice: number;
  };
  dailySummary: DailyRow[];
  equityCurve: EquityPoint[];
  dayOneSprint: EquityPoint[];
  goldCandles: GoldCandle[];
  recentExecutions: Array<{
    id: string;
    time: string;
    symbol: string;
    action: string;
    volume: number;
    price: number;
    pnl: number;
    tag: string;
  }>;
}

type ChartTab = 'equity' | 'day1' | 'candles' | 'daily';

interface GoldPerformanceChartProps {
  data: TelemetryPayload;
}

export function GoldPerformanceChart({ data }: GoldPerformanceChartProps) {
  const [tab, setTab] = useState<ChartTab>('equity');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const W = 760;
  const H = 310;
  const PAD_L = 72;
  const PAD_R = 18;
  const PAD_T = 22;
  const PAD_B = 34;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const lineSeries = tab === 'day1' ? data.dayOneSprint : data.equityCurve;

  const lineGeom = useMemo(() => {
    const pts = lineSeries;
    if (!pts.length) return null;
    const minVal = Math.min(...pts.map((p) => p.balance));
    const maxVal = Math.max(...pts.map((p) => p.balance));
    const span = Math.max(1, maxVal - minVal);

    const coords = pts.map((p, i) => {
      const x = PAD_L + (i / Math.max(1, pts.length - 1)) * plotW;
      const y = PAD_T + plotH - ((p.balance - minVal) / span) * plotH;
      return { x, y, p };
    });

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(PAD_T + plotH).toFixed(1)} L${coords[0].x.toFixed(1)},${(PAD_T + plotH).toFixed(1)} Z`;

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
      val: minVal + span * t,
      y: PAD_T + plotH - t * plotH,
    }));

    return { coords, linePath, areaPath, yTicks, minVal, maxVal };
  }, [lineSeries, plotW, plotH]);

  const candleGeom = useMemo(() => {
    const cs = data.goldCandles;
    if (!cs.length) return null;
    const minP = Math.min(...cs.map((c) => c.l));
    const maxP = Math.max(...cs.map((c) => c.h));
    const pad = Math.max(1, (maxP - minP) * 0.06);
    const lo = minP - pad;
    const hi = maxP + pad;
    const span = Math.max(0.01, hi - lo);
    const stepX = plotW / cs.length;
    const barW = Math.max(2, Math.min(7, stepX * 0.65));

    const items = cs.map((c, i) => {
      const cx = PAD_L + (i + 0.5) * stepX;
      const yH = PAD_T + plotH - ((c.h - lo) / span) * plotH;
      const yL = PAD_T + plotH - ((c.l - lo) / span) * plotH;
      const yO = PAD_T + plotH - ((c.o - lo) / span) * plotH;
      const yC = PAD_T + plotH - ((c.c - lo) / span) * plotH;
      const bull = c.c >= c.o;
      return { cx, yH, yL, yO, yC, bull, barW, c };
    });

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
      val: lo + span * t,
      y: PAD_T + plotH - t * plotH,
    }));

    return { items, yTicks };
  }, [data.goldCandles, plotW, plotH]);

  const dailyGeom = useMemo(() => {
    const ds = data.dailySummary;
    if (!ds.length) return null;
    const maxNet = Math.max(...ds.map((d) => d.netProfit), 1);
    const stepX = plotW / ds.length;
    const barW = Math.min(58, stepX * 0.56);

    const items = ds.map((d, i) => {
      const cx = PAD_L + (i + 0.5) * stepX;
      const h = (Math.max(0, d.netProfit) / maxNet) * plotH;
      const y = PAD_T + plotH - h;
      return { cx, x: cx - barW / 2, y, h, barW, d };
    });

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
      val: maxNet * t,
      y: PAD_T + plotH - t * plotH,
    }));

    return { items, yTicks };
  }, [data.dailySummary, plotW, plotH]);

  const activePoint =
    tab === 'equity' || tab === 'day1'
      ? lineGeom?.coords[hoverIdx ?? lineGeom.coords.length - 1]?.p
      : null;

  const activeCandle =
    tab === 'candles'
      ? candleGeom?.items[hoverIdx ?? candleGeom.items.length - 1]?.c
      : null;

  const activeDaily =
    tab === 'daily'
      ? dailyGeom?.items[hoverIdx ?? dailyGeom.items.length - 1]?.d
      : null;

  const handleSvgPointerMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const frac = Math.max(0, Math.min(1, (relX - PAD_L) / plotW));
    const count =
      tab === 'candles'
        ? data.goldCandles.length
        : tab === 'daily'
          ? data.dailySummary.length
          : lineSeries.length;
    if (count > 0) {
      setHoverIdx(Math.min(count - 1, Math.round(frac * (count - 1))));
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Chart Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-block size-2 rounded-full bg-emerald-400" aria-hidden="true" />
            <span className="font-mono-num text-xs font-semibold uppercase text-amber-300">
              PGT GARGANTUAN · XAUUSD GOLD FEED
            </span>
            <span className="rounded border border-slate-700/80 bg-slate-900 px-1.5 py-0.5 font-mono-num text-[10px] text-slate-300">
              {data.sourceMode === 'metaapi_live' ? 'METAAPI LIVE' : 'VERIFIED AUDIT STREAM'}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Interactive Gold execution telemetry — hover chart to inspect timestamps, XAUUSD spot, lot sizing, and realized PnL.
          </p>
        </div>

        {/* View Switcher */}
        <div role="tablist" aria-label="Gold chart views" className="flex flex-wrap gap-1 rounded-md border border-slate-800 bg-slate-950/90 p-1">
          {(
            [
              { id: 'equity', label: 'Equity Curve' },
              { id: 'day1', label: 'Day 1 (+12,400%)' },
              { id: 'candles', label: 'XAUUSD Candles' },
              { id: 'daily', label: 'Daily PnL' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => {
                setTab(item.id);
                setHoverIdx(null);
                trackEvent('chart_tab_switch', { tab: item.id });
              }}
              className={cn(
                'rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-amber-400',
                tab === item.id
                  ? 'bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/40'
                  : 'text-slate-400 hover:text-slate-200'
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Hover Readout Strip */}
      <div className="grid grid-cols-2 gap-2 rounded-md border border-slate-800/80 bg-slate-950/70 px-3 py-2 sm:grid-cols-4">
        {activePoint && (
          <>
            <div>
              <div className="text-[10px] uppercase text-slate-400">Timestamp</div>
              <div className="font-mono-num text-xs font-semibold text-slate-100">{activePoint.label}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400">Account Equity</div>
              <div className="font-mono-num text-xs font-semibold text-emerald-400">
                {formatUsd(activePoint.balance)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400">XAUUSD Price</div>
              <div className="font-mono-num text-xs font-semibold text-amber-300">
                ${activePoint.price.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400">Active Base / Flip Lot</div>
              <div className="font-mono-num text-xs font-semibold text-sky-300">
                {activePoint.lot.toFixed(2)} / {(activePoint.lot * 2).toFixed(2)} lots
              </div>
            </div>
          </>
        )}

        {activeCandle && (
          <>
            <div>
              <div className="text-[10px] uppercase text-slate-400">M15 Candle</div>
              <div className="font-mono-num text-xs font-semibold text-slate-100">{activeCandle.label}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400">OHLC (XAUUSD)</div>
              <div className="font-mono-num text-xs font-semibold text-amber-300">
                {activeCandle.o.toFixed(2)} / {activeCandle.h.toFixed(2)} / {activeCandle.l.toFixed(2)} / {activeCandle.c.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400">Hedged Legs Filled</div>
              <div className="font-mono-num text-xs font-semibold text-sky-300">{activeCandle.legs} fills</div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400">Bar Net Realized</div>
              <div
                className={cn(
                  'font-mono-num text-xs font-semibold',
                  activeCandle.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                )}
              >
                {formatSignedUsd(activeCandle.netPnl)}
              </div>
            </div>
          </>
        )}

        {activeDaily && (
          <>
            <div>
              <div className="text-[10px] uppercase text-slate-400">Session Date</div>
              <div className="font-mono-num text-xs font-semibold text-slate-100">{activeDaily.date}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400">Net Session Profit</div>
              <div className="font-mono-num text-xs font-semibold text-emerald-400">
                {formatSignedUsd(activeDaily.netProfit)} ({formatPct(activeDaily.dailyReturnPct)})
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400">Entries / CloseBy Pairs</div>
              <div className="font-mono-num text-xs font-semibold text-sky-300">
                {activeDaily.legs.toLocaleString()} / {activeDaily.closeByPairs.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400">Ending Balance</div>
              <div className="font-mono-num text-xs font-semibold text-amber-300">
                {formatUsd(activeDaily.endBalance)}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Main SVG Viewport */}
      <div className="relative w-full overflow-hidden rounded-md border border-slate-800/80 bg-[#040814]">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full select-none"
          role="img"
          aria-label="PGT Gargantuan XAUUSD Gold trading performance chart"
          onMouseMove={handleSvgPointerMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id="pgtGoldArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#eab308" stopOpacity="0.30" />
              <stop offset="100%" stopColor="#eab308" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* EQUITY OR DAY 1 LINE CHART */}
          {(tab === 'equity' || tab === 'day1') && lineGeom && (
            <>
              {lineGeom.yTicks.map((tk, i) => (
                <g key={i}>
                  <line
                    x1={PAD_L}
                    x2={W - PAD_R}
                    y1={tk.y}
                    y2={tk.y}
                    stroke="#1e293b"
                    strokeDasharray="3 4"
                    strokeWidth="1"
                  />
                  <text
                    x={PAD_L - 8}
                    y={tk.y + 3}
                    textAnchor="end"
                    fill="#94a3b8"
                    fontSize="10"
                    className="font-mono-num"
                  >
                    {formatUsd(tk.val, true)}
                  </text>
                </g>
              ))}

              {/* Day-1 $125,000 Milestone Callout Line */}
              {tab === 'day1' && lineGeom.maxVal >= 125000 && (
                (() => {
                  const y125 =
                    PAD_T +
                    plotH -
                    ((125000 - lineGeom.minVal) / Math.max(1, lineGeom.maxVal - lineGeom.minVal)) *
                      plotH;
                  return (
                    <g>
                      <line
                        x1={PAD_L}
                        x2={W - PAD_R}
                        y1={y125}
                        y2={y125}
                        stroke="#38bdf8"
                        strokeDasharray="5 4"
                        strokeWidth="1.2"
                      />
                      <rect x={PAD_L + 8} y={y125 - 18} width="186" height="16" rx="3" fill="#0c192f" stroke="#38bdf8" strokeWidth="0.8" />
                      <text x={PAD_L + 14} y={y125 - 7} fill="#7dd3fc" fontSize="9.5" className="font-mono-num">
                        $125,000 MILESTONE (+12,400%)
                      </text>
                    </g>
                  );
                })()
              )}

              <path d={lineGeom.areaPath} fill="url(#pgtGoldArea)" />
              <path
                d={lineGeom.linePath}
                fill="none"
                stroke="#f5c451"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />

              {/* X-axis sparse labels */}
              {[0, 0.25, 0.5, 0.75, 1].map((f, idx) => {
                const c = lineGeom.coords[Math.round(f * (lineGeom.coords.length - 1))];
                return (
                  <text
                    key={idx}
                    x={c.x}
                    y={H - 10}
                    textAnchor={idx === 0 ? 'start' : idx === 4 ? 'end' : 'middle'}
                    fill="#94a3b8"
                    fontSize="10"
                    className="font-mono-num"
                  >
                    {c.p.label}
                  </text>
                );
              })}

              {/* Hover crosshair */}
              {hoverIdx !== null && lineGeom.coords[hoverIdx] && (
                <g>
                  <line
                    x1={lineGeom.coords[hoverIdx].x}
                    x2={lineGeom.coords[hoverIdx].x}
                    y1={PAD_T}
                    y2={PAD_T + plotH}
                    stroke="#94a3b8"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  <circle
                    cx={lineGeom.coords[hoverIdx].x}
                    cy={lineGeom.coords[hoverIdx].y}
                    r="4.5"
                    fill="#f5c451"
                    stroke="#03060d"
                    strokeWidth="2"
                  />
                </g>
              )}
            </>
          )}

          {/* XAUUSD M15 CANDLESTICK CHART WITH TRADE OVERLAYS */}
          {tab === 'candles' && candleGeom && (
            <>
              {candleGeom.yTicks.map((tk, i) => (
                <g key={i}>
                  <line
                    x1={PAD_L}
                    x2={W - PAD_R}
                    y1={tk.y}
                    y2={tk.y}
                    stroke="#1e293b"
                    strokeDasharray="3 4"
                    strokeWidth="1"
                  />
                  <text
                    x={PAD_L - 8}
                    y={tk.y + 3}
                    textAnchor="end"
                    fill="#94a3b8"
                    fontSize="10"
                    className="font-mono-num"
                  >
                    ${tk.val.toFixed(0)}
                  </text>
                </g>
              ))}

              {candleGeom.items.map((it, idx) => {
                const color = it.bull ? '#34d399' : '#fb7185';
                const top = Math.min(it.yO, it.yC);
                const bodyH = Math.max(1.5, Math.abs(it.yC - it.yO));
                return (
                  <g key={idx}>
                    <line x1={it.cx} x2={it.cx} y1={it.yH} y2={it.yL} stroke={color} strokeWidth="1" />
                    <rect
                      x={it.cx - it.barW / 2}
                      y={top}
                      width={it.barW}
                      height={bodyH}
                      fill={color}
                      opacity={hoverIdx === idx ? 1 : 0.85}
                    />
                    {it.c.legs > 0 && (
                      <circle
                        cx={it.cx}
                        cy={it.c.netPnl >= 0 ? it.yH - 5 : it.yL + 5}
                        r={it.c.legs > 30 ? 2.4 : 1.6}
                        fill={it.c.netPnl >= 0 ? '#f5c451' : '#38bdf8'}
                      />
                    )}
                  </g>
                );
              })}

              {[0, 0.33, 0.66, 1].map((f, idx) => {
                const it = candleGeom.items[Math.round(f * (candleGeom.items.length - 1))];
                return (
                  <text
                    key={idx}
                    x={it.cx}
                    y={H - 10}
                    textAnchor={idx === 0 ? 'start' : idx === 3 ? 'end' : 'middle'}
                    fill="#94a3b8"
                    fontSize="10"
                    className="font-mono-num"
                  >
                    {it.c.label}
                  </text>
                );
              })}

              {hoverIdx !== null && candleGeom.items[hoverIdx] && (
                <line
                  x1={candleGeom.items[hoverIdx].cx}
                  x2={candleGeom.items[hoverIdx].cx}
                  y1={PAD_T}
                  y2={PAD_T + plotH}
                  stroke="#f5c451"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
              )}
            </>
          )}

          {/* DAILY NET PNL BAR CHART */}
          {tab === 'daily' && dailyGeom && (
            <>
              {dailyGeom.yTicks.map((tk, i) => (
                <g key={i}>
                  <line
                    x1={PAD_L}
                    x2={W - PAD_R}
                    y1={tk.y}
                    y2={tk.y}
                    stroke="#1e293b"
                    strokeDasharray="3 4"
                    strokeWidth="1"
                  />
                  <text
                    x={PAD_L - 8}
                    y={tk.y + 3}
                    textAnchor="end"
                    fill="#94a3b8"
                    fontSize="10"
                    className="font-mono-num"
                  >
                    {formatUsd(tk.val, true)}
                  </text>
                </g>
              ))}

              {dailyGeom.items.map((it, idx) => (
                <g key={idx}>
                  <rect
                    x={it.x}
                    y={it.y}
                    width={it.barW}
                    height={it.h}
                    rx="3"
                    fill={hoverIdx === idx ? '#f5c451' : '#d4b157'}
                    opacity={hoverIdx === idx ? 1 : 0.85}
                  />
                  <text
                    x={it.cx}
                    y={it.y - 6}
                    textAnchor="middle"
                    fill="#e2e8f0"
                    fontSize="10"
                    className="font-mono-num"
                  >
                    {formatUsd(it.d.netProfit, true)}
                  </text>
                  <text
                    x={it.cx}
                    y={H - 10}
                    textAnchor="middle"
                    fill="#94a3b8"
                    fontSize="10"
                    className="font-mono-num"
                  >
                    {it.d.label}
                  </text>
                </g>
              ))}
            </>
          )}
        </svg>
      </div>
    </div>
  );
}
