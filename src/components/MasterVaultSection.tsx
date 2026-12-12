import React from 'react';
import { Crown, AlertTriangle, ArrowRight, CheckCircle2 } from 'lucide-react';
import { SpatialFrame } from './SpatialFrame';

interface MasterVaultSectionProps {
  onOpenMasterCheckout: () => void;
}

export function MasterVaultSection({ onOpenMasterCheckout }: MasterVaultSectionProps) {
  return (
    <section id="master-tier" className="scroll-mt-24 py-14">
      <SpatialFrame accent="gold" innerClassName="p-6 sm:p-8 lg:p-10 bg-[#080f20]/95">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          {/* Left Narrative */}
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 font-mono-num text-[11px] font-semibold uppercase text-amber-300">
              <Crown className="size-3.5" aria-hidden="true" />
              <span>Master Level Clone Expert Allocation</span>
            </div>

            <h2 className="text-balance mt-4 text-3xl font-bold text-white sm:text-4xl">
              $150,000 Master Access. Free $1,000,000 TradeLocker Account. Keep 100% of Profits.
            </h2>

            <p className="text-pretty mt-3 text-sm leading-relaxed text-slate-300">
              Built for institutional operators and master-level clone traders who want full profit retention with zero split. Receive unlimited access to a pre-provisioned $1,000,000 TradeLocker account wired directly into the proprietary <strong className="text-amber-300">PGT Gargantuan</strong> execution engine via the TradeLocker Public API.
            </p>

            <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
              {[
                'Free $1,000,000 TradeLocker trading account included',
                'Unlimited direct access to PGT Gargantuan XAUUSD engine',
                '100% of all net profits retained (0% performance split)',
                'Full 50.00 base / 100.00 flip lot scaling active via API',
              ].map((item) => (
                <div
                  key={item}
                  className="flex items-start gap-2 rounded-md border border-slate-800/90 bg-slate-950/70 p-2.5 text-xs text-slate-200"
                >
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-400" aria-hidden="true" />
                  <span>{item}</span>
                </div>
              ))}
            </div>

            {/* Mandatory 10% Total-Loss Account Closure Disclaimer */}
            <div className="mt-6 rounded-md border border-amber-500/40 bg-amber-950/25 p-4">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-400" aria-hidden="true" />
                <div className="text-xs leading-relaxed text-amber-100/90">
                  <strong className="font-semibold text-amber-300">
                    Mandatory 10% Total-Loss Account Closure Rule &amp; Performance Disclaimer:
                  </strong>{' '}
                  The complimentary $1,000,000 TradeLocker Master account carries a strict hard initial 10% total-loss limit ($900,000 equity floor). If total account loss reaches 10% at any point, automated TradeLocker API risk controls immediately close all open positions, cancel pending orders, and permanently close the allocated account. Historical and demonstrated XAUUSD results reflect specific volatility conditions and execution environments; future live performance is never guaranteed and trading leveraged derivatives carries substantial risk of loss.
                </div>
              </div>
            </div>
          </div>

          {/* Right Action Vault Card */}
          <div className="lg:col-span-5">
            <div className="rounded-lg border border-amber-400/35 bg-[#040814] p-6">
              <div className="font-mono-num text-[11px] uppercase text-sky-400">
                DIRECT MASTER ALLOCATION
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono-num text-4xl font-bold text-white">$150,000</span>
                <span className="text-xs text-slate-400">USD one-time</span>
              </div>

              <div className="mt-5 space-y-2.5 border-y border-slate-800 py-4 font-mono-num text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Complimentary Account</span>
                  <span className="font-semibold text-amber-300">$1,000,000 TradeLocker</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Profit Retention</span>
                  <span className="font-semibold text-emerald-400">100% User / 0% PGT</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Algorithm Binding</span>
                  <span className="text-slate-100">PGT Gargantuan (Unlimited)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Max Total Loss Closure</span>
                  <span className="text-rose-400">10% ($900,000 Equity Floor)</span>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenMasterCheckout}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-md bg-amber-400 px-4 py-3 text-sm font-bold text-slate-950 transition-colors duration-150 hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
              >
                <span>Activate $150,000 Master Vault</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>

              <p className="mt-3 text-center text-[11px] text-slate-400">
                Includes built-in wire, crypto, and card checkout modal + direct TradeLocker API provisioning.
              </p>
            </div>
          </div>
        </div>
      </SpatialFrame>
    </section>
  );
}
