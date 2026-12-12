import React from 'react';
import { Check, ArrowRight } from 'lucide-react';
import { COPY_SLOT_TIERS, type SplitTier } from '../data/config';
import { SpatialFrame } from './SpatialFrame';
import { cn } from '../lib/cn';

interface CopySlotTiersProps {
  onSelectTier: (tier: SplitTier) => void;
}

export function CopySlotTiers({ onSelectTier }: CopySlotTiersProps) {
  return (
    <section id="copy-slots" className="scroll-mt-24 py-14">
      <div className="mb-8 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="font-mono-num text-xs font-semibold uppercase text-sky-400">
            COPY SLOT ALLOCATION · $1,000 ACCESS
          </p>
          <h2 className="text-balance mt-1.5 text-3xl font-bold text-white sm:text-4xl">
            Keep up to 90% of trading performance.
          </h2>
          <p className="text-pretty mt-2 max-w-2xl text-sm text-slate-300">
            Purchase a $1,000 Copy Slot, enter your MT4, MT5, or TradeLocker credentials immediately after checkout, and let our API mirror PGT Gargantuan with automatic balance-proportional lot sizing.
          </p>
        </div>
        <div className="rounded-md border border-slate-800 bg-slate-950/80 px-3.5 py-2 font-mono-num text-xs text-slate-300">
          One-time Slot Access: <strong className="text-amber-300">$1,000 USD</strong>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {COPY_SLOT_TIERS.map((tier, idx) => {
          const featured = idx === 1;
          return (
            <SpatialFrame
              key={tier.id}
              accent={featured ? 'gold' : 'slate'}
              innerClassName={cn(
                'flex h-full flex-col justify-between p-5',
                featured && 'border-amber-400/40 bg-[#0a1226]/95'
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num text-xs font-semibold uppercase text-sky-400">
                    {tier.name}
                  </span>
                  {tier.preferredBrokerRequired ? (
                    <span className="rounded border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 font-mono-num text-[10px] text-amber-300">
                      PREFERRED BROKER
                    </span>
                  ) : (
                    <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono-num text-[10px] text-slate-300">
                      MT4 / MT5 / TL
                    </span>
                  )}
                </div>

                <div className="mt-4 flex items-baseline gap-2">
                  <span className="font-mono-num text-4xl font-bold text-white">
                    {tier.userSplit}/{tier.pgtSplit}
                  </span>
                  <span className="text-xs font-medium text-emerald-400">Split Your Way</span>
                </div>

                <div className="mt-1.5 font-mono-num text-sm font-medium text-amber-300">
                  Account Balance: {tier.rangeLabel}
                </div>

                <p className="text-pretty mt-3 text-xs leading-relaxed text-slate-400">
                  {tier.summary}
                </p>

                <ul className="mt-4 space-y-2 border-t border-slate-800/80 pt-4">
                  {tier.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2 text-xs text-slate-300">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-amber-400" aria-hidden="true" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 pt-3">
                <button
                  type="button"
                  onClick={() => onSelectTier(tier)}
                  className={cn(
                    'flex w-full items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400',
                    featured
                      ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                      : 'border border-slate-700 bg-slate-900 text-white hover:border-amber-400/60 hover:bg-slate-800'
                  )}
                >
                  <span>Reserve $1,000 Copy Slot</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </button>
              </div>
            </SpatialFrame>
          );
        })}
      </div>
    </section>
  );
}
