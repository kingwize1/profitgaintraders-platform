import React from 'react';
import { RefreshCw, Radio } from 'lucide-react';
import { cn, formatSignedUsd } from '../lib/cn';

export interface QuantGptBriefData {
  source: string;
  updatedAt: string;
  headline: string;
  regime: string;
  goldSpot: number;
  m1TrailRange: string;
  sessionStatus: string;
  briefWords: number;
  summary: string;
  signals: Array<{ label: string; value: string }>;
}

interface QuantGptRailProps {
  brief: QuantGptBriefData | null;
  loading: boolean;
  onRefresh: () => void;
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

export function QuantGptRail({
  brief,
  loading,
  onRefresh,
  recentExecutions,
}: QuantGptRailProps) {
  return (
    <div className="flex flex-col gap-3">
      {/* QuantGPT "BRIEF ME" Card inspired by nexus-spatial-os-card-sm.mp4 */}
      <div className="rounded-lg border border-slate-800/90 bg-slate-950/80 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="font-mono-num text-[10px] uppercase text-sky-400">
              “BRIEF ME” · QUANTGPT MCP
            </div>
            <h3 className="text-balance text-sm font-semibold text-slate-100">
              Gold session, in under 120 words.
            </h3>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh QuantGPT session brief"
            className="flex size-8 items-center justify-center rounded-md border border-slate-800 bg-slate-900 text-slate-300 transition-colors duration-150 hover:border-sky-400/50 hover:text-sky-300 disabled:opacity-50"
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} aria-hidden="true" />
          </button>
        </div>

        {brief ? (
          <div className="mt-2.5 space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono-num text-[10px] text-sky-300">
                {brief.regime}
              </span>
              <span className="font-mono-num text-[10px] text-slate-400">
                {brief.source === 'quantgpt_mcp_live' ? 'LIVE MCP' : 'QUANTGPT READY'}
              </span>
            </div>

            <p className="text-pretty text-xs leading-relaxed text-slate-300">
              {brief.summary}
            </p>

            <div className="grid grid-cols-2 gap-1.5 pt-1">
              {brief.signals.map((sig) => (
                <div
                  key={sig.label}
                  className="rounded border border-slate-800/80 bg-[#050a16] px-2 py-1.5"
                >
                  <div className="text-[10px] text-slate-400">{sig.label}</div>
                  <div className="font-mono-num truncate text-[11px] font-semibold text-slate-100">
                    {sig.value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-2" aria-busy="true">
            <div className="h-3 w-2/3 animate-pulse rounded bg-slate-800" />
            <div className="h-16 w-full animate-pulse rounded bg-slate-800/70" />
          </div>
        )}
      </div>

      {/* Live Sanitized PGT Gargantuan Execution Feed */}
      <div className="rounded-lg border border-slate-800/90 bg-slate-950/80 p-3.5">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Radio className="size-3.5 text-emerald-400" aria-hidden="true" />
            <span className="font-mono-num text-xs font-semibold uppercase text-slate-200">
              PGT Gargantuan Tape
            </span>
          </div>
          <span className="font-mono-num text-[10px] text-slate-400">XAUUSD · CLOSE_BY</span>
        </div>

        <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
          {recentExecutions.slice(0, 10).map((ex) => (
            <div
              key={ex.id}
              className="flex items-center justify-between gap-2 rounded border border-slate-800/70 bg-[#050a16] px-2.5 py-1.5 text-[11px]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      'font-mono-num font-semibold',
                      ex.action === 'CLOSE_BY'
                        ? 'text-amber-300'
                        : ex.action === 'BUY STOP'
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                    )}
                  >
                    {ex.action}
                  </span>
                  <span className="font-mono-num text-slate-300">{ex.volume.toFixed(2)}</span>
                  <span className="font-mono-num text-slate-500">@ {ex.price.toFixed(2)}</span>
                </div>
                <div className="truncate text-[10px] text-slate-500">{ex.time} · PGT Gargantuan</div>
              </div>
              <div
                className={cn(
                  'font-mono-num shrink-0 font-semibold',
                  ex.pnl > 0 ? 'text-emerald-400' : ex.pnl < 0 ? 'text-rose-400' : 'text-slate-400'
                )}
              >
                {ex.action === 'CLOSE_BY' ? formatSignedUsd(ex.pnl) : 'HEDGED'}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
