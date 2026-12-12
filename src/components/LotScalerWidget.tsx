import React, { useState } from 'react';
import { Sliders, ShieldCheck } from 'lucide-react';
import { computeScaledLots } from '../data/config';
import { cn, formatUsd } from '../lib/cn';

interface LotScalerWidgetProps {
  masterBaseLot: number;
  onSelectCopySlot: (balance: number) => void;
  onSelectMaster: () => void;
}

const PRESETS = [1000, 5000, 10000, 25000, 100000, 250000, 1000000];

export function LotScalerWidget({
  masterBaseLot,
  onSelectCopySlot,
  onSelectMaster,
}: LotScalerWidgetProps) {
  const [balanceInput, setBalanceInput] = useState<string>('10000');
  const numericBal = Math.max(1000, Number(balanceInput.replace(/[^0-9.]/g, '')) || 1000);
  const scaled = computeScaledLots(numericBal, masterBaseLot, false);

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-slate-800/90 bg-slate-950/80 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sliders className="size-4 text-amber-400" aria-hidden="true" />
          <span className="font-mono-num text-xs font-semibold uppercase text-slate-200">
            API Live Lot Scaler
          </span>
        </div>
        <span className="font-mono-num text-[10px] text-sky-300">
          Master: {masterBaseLot.toFixed(2)} / {(masterBaseLot * 2).toFixed(2)} lots
        </span>
      </div>

      <p className="text-pretty text-xs text-slate-400">
        Every connected account auto-scales XAUUSD lot sizes in real time via MetaApi or TradeLocker API against the active live account.
      </p>

      <div>
        <label htmlFor="lot-scaler-balance" className="mb-1 block text-[11px] font-medium text-slate-300">
          Your Trading Account Balance (USD)
        </label>
        <input
          id="lot-scaler-balance"
          type="text"
          inputMode="decimal"
          value={balanceInput}
          onChange={(e) => setBalanceInput(e.target.value)}
          placeholder="10000"
          className="font-mono-num w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
        />
      </div>

      <div className="flex flex-wrap gap-1">
        {PRESETS.map((amt) => (
          <button
            key={amt}
            type="button"
            onClick={() => setBalanceInput(String(amt))}
            className={cn(
              'font-mono-num rounded border px-2 py-0.5 text-[11px] transition-colors duration-150',
              numericBal === amt
                ? 'border-amber-400/70 bg-amber-400/15 text-amber-300'
                : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200'
            )}
          >
            {amt >= 1000000 ? '$1M' : `$${amt / 1000}K`}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-md border border-slate-800 bg-[#050a16] p-2.5">
        <div>
          <div className="text-[10px] uppercase text-slate-400">Base Entry Lot (L)</div>
          <div className="font-mono-num text-base font-bold text-amber-300">
            {scaled.baseLot.toFixed(2)} lots
          </div>
        </div>
        <div>
          <div className="text-[10px] uppercase text-slate-400">Hedge Reversal (2L)</div>
          <div className="font-mono-num text-base font-bold text-sky-300">
            {scaled.flipLot.toFixed(2)} lots
          </div>
        </div>
        <div>
          <div className="text-[10px] uppercase text-slate-400">Performance Split</div>
          <div className="font-mono-num text-sm font-semibold text-emerald-400">
            {scaled.userSplit}% You / {scaled.pgtSplit}% PGT
          </div>
        </div>
        <div>
          <div className="text-[10px] uppercase text-slate-400">Active Ratio</div>
          <div className="font-mono-num text-sm font-semibold text-slate-200">
            {scaled.masterRatioPct.toFixed(2)}% of Master
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
        <ShieldCheck className="size-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
        <span>
          Tier: <strong className="text-slate-200">{scaled.tierName}</strong>
          {scaled.preferredRequired ? ' (Preferred Broker Required)' : ' (Any Preferred Broker)'}
        </span>
      </div>

      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={() => onSelectCopySlot(numericBal)}
          className="flex-1 rounded-md bg-amber-400 px-3 py-2 text-xs font-semibold text-slate-950 transition-colors duration-150 hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
        >
          Lock $1,000 Slot ({formatUsd(numericBal, true)})
        </button>
        {numericBal >= 100000 && (
          <button
            type="button"
            onClick={onSelectMaster}
            className="rounded-md border border-amber-400/50 bg-amber-400/10 px-2.5 py-2 text-xs font-semibold text-amber-300 transition-colors duration-150 hover:bg-amber-400/20"
          >
            $150K Master
          </button>
        )}
      </div>
    </div>
  );
}
