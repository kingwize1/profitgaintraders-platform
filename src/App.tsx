import React, { useState, useEffect, useCallback } from 'react';
import { ArrowRight, ShieldAlert, Cpu, Layers, Activity } from 'lucide-react';
import { type BrokerConfig, type SplitTier } from './data/config';
import { SpatialFrame } from './components/SpatialFrame';
import { CoreOrb } from './components/CoreOrb';
import { GoldPerformanceChart, type TelemetryPayload } from './components/GoldPerformanceChart';
import { LotScalerWidget } from './components/LotScalerWidget';
import { QuantGptRail, type QuantGptBriefData } from './components/QuantGptRail';
import { CopySlotTiers } from './components/CopySlotTiers';
import { MasterVaultSection } from './components/MasterVaultSection';
import { BrokerIframeHub } from './components/BrokerIframeHub';
import {
  CheckoutOnboardingModal,
  type CheckoutModalConfig,
} from './components/CheckoutOnboardingModal';
import { AdminDashboard } from './components/AdminDashboard';
import { fireTrackingPixel, initScrollTracker, trackEvent } from './lib/tracker';
import { formatUsd, formatPct } from './lib/cn';

interface HealthStatus {
  integrations?: {
    metaApiConfigured?: boolean;
    tradeLockerApiBase?: string;
    quantGptConfigured?: boolean;
    stripeConfigured?: boolean;
  };
}

const INITIAL_TELEMETRY: TelemetryPayload = {
  algorithm: 'PGT Gargantuan',
  instrument: 'XAUUSD',
  sourceMode: 'verified_telemetry_seed',
  summary: {
    initialDeposit: 1000,
    dayOneMilestoneEquity: 125000,
    dayOneMilestoneGrowthPct: 12400,
    dayOneCloseBalance: 566498.05,
    currentBalance: 21441616.03,
    currentEquity: 21475866.03,
    totalGrossProfit: 28449748.15,
    totalCommission: -7119537.6,
    totalSwap: 0,
    netRealizedProfit: 21440616.03,
    totalGrowthPct: 2147487,
    totalEntries: 34321,
    totalCloseByPairs: 18860,
    masterBaseLot: 50,
    masterFlipLot: 100,
    trailFormula: '20% × max(M1 Range[0], M1 Range[1])',
    sessionWindow: '02:00 – 23:00 Server Time (Zero Overnight Swap)',
    lastGoldPrice: 3693.64,
  },
  dailySummary: [],
  equityCurve: [
    { ts: 1796291819, label: 'Dec 03 09:57', balance: 1000, price: 3660.99, lot: 0.1 },
    { ts: 1796943075, label: 'Dec 10 22:51', balance: 21475866.03, price: 3693.64, lot: 50 },
  ],
  dayOneSprint: [
    { ts: 1796291819, label: '09:57', balance: 1000, price: 3660.99, lot: 0.1 },
    { ts: 1796338800, label: '23:00', balance: 566498.05, price: 3742.52, lot: 50 },
  ],
  goldCandles: [],
  recentExecutions: [],
};

export default function App() {
  const isAdminRoute = typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');
  const [telemetry, setTelemetry] = useState<TelemetryPayload>(INITIAL_TELEMETRY);
  const [brief, setBrief] = useState<QuantGptBriefData | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [modalConfig, setModalConfig] = useState<CheckoutModalConfig | null>(null);

  const fetchQuantBrief = useCallback(async () => {
    setBriefLoading(true);
    try {
      const res = await fetch('/api/quantgpt/brief');
      if (res.ok) {
        setBrief((await res.json()) as QuantGptBriefData);
      }
    } catch {
      // Static local preview fallback
      setBrief({
        source: 'quantgpt_ready_seed',
        updatedAt: new Date().toISOString(),
        headline: 'XAUUSD Volatility Regime & Hedged Series Readiness',
        regime: 'ELEVATED VOLATILITY · TRENDING',
        goldSpot: INITIAL_TELEMETRY.summary.lastGoldPrice,
        m1TrailRange: '20% Dynamic M1 Max Range',
        sessionStatus: 'ACTIVE (02:00 – 23:00 Server · Zero Swap)',
        briefWords: 88,
        summary:
          'Gold (XAUUSD) continues printing clean intraday range expansions suited for PGT Gargantuan’s dynamic 20% M1 trailing stop-and-reverse engine. Opposing hedge legs maintain flat margin across accumulated 20-leg cycles before collapsing via CloseBy at zero exit spread. Overnight rollover exposure is eliminated through the 23:00 server flatten and 02:00 re-entry straddle.',
        signals: [
          { label: 'Instrument', value: 'XAUUSD Spot' },
          { label: 'Volatility Regime', value: 'High Intraday' },
          { label: 'Trail Factor', value: '0.20 × M1 Max' },
          { label: 'Swap Exposure', value: '$0.00 (EOD Flat)' },
        ],
      });
    } finally {
      setBriefLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdminRoute) return;
    fireTrackingPixel();
    trackEvent('page_view', { title: document.title });
    const cleanupScroll = initScrollTracker();
    return cleanupScroll;
  }, [isAdminRoute]);

  useEffect(() => {
    if (isAdminRoute) return;
    let active = true;
    fetch('/api/live/performance')
      .then((r) => (r.ok ? r.json() : fetch('/data/pgt_telemetry.json').then((r2) => (r2.ok ? r2.json() : null))))
      .then((data) => {
        if (active && data && data.summary) setTelemetry(data as TelemetryPayload);
      })
      .catch(() => {
        fetch('/data/pgt_telemetry.json')
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (active && data && data.summary) setTelemetry(data as TelemetryPayload);
          })
          .catch(() => {});
      });

    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setHealth(data as HealthStatus);
      })
      .catch(() => {});

    fetchQuantBrief();
    return () => {
      active = false;
    };
  }, [fetchQuantBrief]);

  const s = telemetry.summary;

  if (isAdminRoute) {
    return <AdminDashboard />;
  }

  const openCopySlot = (balance = 10000, platform: 'MT4' | 'MT5' | 'TradeLocker' = 'MT5') => {
    trackEvent('copy_slot_open', { balance, platform });
    setModalConfig({ mode: 'copy_slot', initialBalance: balance, initialPlatform: platform });
  };

  const openMaster = () => {
    trackEvent('master_vault_open', { priceUsd: 150000, accountSize: 1000000 });
    setModalConfig({ mode: 'master', initialBalance: 1000000, initialPlatform: 'TradeLocker' });
  };

  const handleSelectTier = (tier: SplitTier) => {
    openCopySlot(tier.minBalance, 'MT5');
  };

  const handleConnectBroker = (broker: BrokerConfig) => {
    openCopySlot(10000, broker.platform);
  };

  return (
    <div className="spatial-void min-h-dvh text-slate-100">
      {/* Top Fixed Spatial Header */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#03060d]/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <a href="#top" className="flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-amber-400">
            <span className="flex size-8 items-center justify-center rounded border border-amber-400/60 bg-amber-400/10 font-mono-num text-xs font-bold text-amber-300">
              PGT
            </span>
            <div className="leading-tight">
              <div className="text-sm font-bold text-white">PROFITGAINTRADERS</div>
              <div className="font-mono-num text-[10px] text-sky-400">PGT GARGANTUAN OS</div>
            </div>
          </a>

          <nav aria-label="Primary" className="hidden items-center gap-5 text-xs font-medium text-slate-300 lg:flex">
            <a href="#live-dashboard" className="hover:text-amber-300">Live Gold Chart</a>
            <a href="#copy-slots" className="hover:text-amber-300">Copy Slots ($1K)</a>
            <a href="#master-tier" className="hover:text-amber-300">Master $150K</a>
            <a href="#brokers" className="hover:text-amber-300">Preferred Brokers</a>
            <a href="#api-architecture" className="hover:text-amber-300">API Engine</a>
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-1.5 rounded border border-slate-800 bg-slate-950 px-2.5 py-1 font-mono-num text-[11px] sm:flex">
              <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
              <span className="text-slate-400">XAUUSD</span>
              <span className="font-semibold text-amber-300">${s.lastGoldPrice.toFixed(2)}</span>
            </div>
            <button
              type="button"
              onClick={() => openCopySlot(10000)}
              className="rounded-md bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 transition-colors duration-150 hover:bg-amber-300"
            >
              Reserve $1K Slot
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-7xl px-4 pb-24 sm:px-6">
        {/* HERO SECTION */}
        <section className="pt-10 pb-8 text-center sm:pt-14 sm:pb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-800 bg-slate-950/90 px-3.5 py-1 font-mono-num text-[11px] text-sky-300">
            <span className="size-1.5 rounded-full bg-amber-400" aria-hidden="true" />
            <span>PGT GARGANTUAN · LIVE GOLD EXECUTION TERMINAL</span>
          </div>

          <h1 className="text-balance mx-auto mt-4 max-w-4xl text-4xl font-bold text-white sm:text-5xl lg:text-6xl">
            Your Money. Our Bots.{' '}
            <span className="text-amber-300">Maximum Gains.</span>
          </h1>

          <p className="text-pretty mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
            We here at <strong className="text-white">profitgaintraders.com</strong> are here to show anyone that they can easily make money in the markets with the right expertise, precision and automation.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => openCopySlot(10000)}
              className="inline-flex items-center gap-2 rounded-md bg-amber-400 px-5 py-3 text-sm font-bold text-slate-950 transition-colors duration-150 hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              <span>Purchase $1,000 Copy Slot</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={openMaster}
              className="inline-flex items-center gap-2 rounded-md border border-amber-400/50 bg-amber-400/10 px-5 py-3 text-sm font-semibold text-amber-200 transition-colors duration-150 hover:bg-amber-400/20"
            >
              <span>$150,000 Master Clone ($1M Account)</span>
            </button>
            <a
              href="#brokers"
              className="inline-flex items-center gap-2 rounded-md border border-slate-700 bg-slate-950 px-5 py-3 text-sm font-semibold text-slate-200 transition-colors duration-150 hover:border-slate-500 hover:text-white"
            >
              <span>Open Preferred Broker</span>
            </a>
          </div>
        </section>

        {/* CENTERPIECE SPATIAL OS COMMAND DASHBOARD (modeled directly on nexus-spatial-os-card-sm.mp4) */}
        <section id="live-dashboard" className="scroll-mt-20">
          <SpatialFrame accent="gold" innerClassName="p-4 sm:p-5">
            {/* Inner Spatial OS Status Bar */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
              <div className="flex items-center gap-3">
                <span className="font-mono-num text-xs font-bold uppercase text-white">
                  PGT GARGANTUAN
                </span>
                <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono-num text-[10px] text-emerald-300">
                  HEDGED CLOSE_BY ACTIVE
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 font-mono-num text-[10px]">
                <span className="rounded border border-slate-800 bg-slate-950 px-2 py-1 text-slate-300">
                  MetaApi:{' '}
                  <strong className={health?.integrations?.metaApiConfigured ? 'text-emerald-400' : 'text-amber-300'}>
                    {health?.integrations?.metaApiConfigured ? 'LIVE' : 'BRIDGE READY'}
                  </strong>
                </span>
                <span className="rounded border border-slate-800 bg-slate-950 px-2 py-1 text-slate-300">
                  TradeLocker: <strong className="text-emerald-400">PUBLIC API</strong>
                </span>
                <span className="rounded border border-slate-800 bg-slate-950 px-2 py-1 text-slate-300">
                  QuantGPT:{' '}
                  <strong className={health?.integrations?.quantGptConfigured ? 'text-emerald-400' : 'text-sky-300'}>
                    {health?.integrations?.quantGptConfigured ? 'MCP LIVE' : 'MCP READY'}
                  </strong>
                </span>
              </div>
            </div>

            {/* 3-Column Spatial OS Command Grid */}
            <div className="grid gap-4 xl:grid-cols-12">
              {/* LEFT RAIL: Live Account Telemetry & Lot Scaler */}
              <div className="flex flex-col gap-3 xl:col-span-3">
                <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-1">
                  <div className="rounded-lg border border-slate-800/90 bg-slate-950/80 p-3.5">
                    <div className="font-mono-num text-[10px] uppercase text-slate-400">
                      PGT Gargantuan Equity
                    </div>
                    <div className="font-mono-num mt-1 text-xl font-bold text-white sm:text-2xl">
                      {formatUsd(s.currentEquity)}
                    </div>
                    <div className="font-mono-num mt-0.5 text-[11px] text-emerald-400">
                      From {formatUsd(s.initialDeposit)} · {formatPct(s.totalGrowthPct)}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800/90 bg-slate-950/80 p-3.5">
                    <div className="font-mono-num text-[10px] uppercase text-slate-400">
                      Day 1 Milestone (&lt;24h)
                    </div>
                    <div className="font-mono-num mt-1 text-xl font-bold text-amber-300 sm:text-2xl">
                      {formatUsd(s.dayOneMilestoneEquity)}
                    </div>
                    <div className="font-mono-num mt-0.5 text-[11px] text-sky-300">
                      +12,400% Growth · $0.00 Swap
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-800/80 bg-slate-950/70 p-3 font-mono-num text-xs">
                  <div>
                    <div className="text-[10px] text-slate-400">Filled Legs</div>
                    <div className="font-semibold text-white">{s.totalEntries.toLocaleString()}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">CloseBy Pairs</div>
                    <div className="font-semibold text-amber-300">{s.totalCloseByPairs.toLocaleString()}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Active Net</div>
                    <div className="font-semibold text-sky-300">±{s.masterBaseLot.toFixed(2)} lots</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Overnight Swap</div>
                    <div className="font-semibold text-emerald-400">$0.00</div>
                  </div>
                </div>

                <LotScalerWidget
                  masterBaseLot={s.masterBaseLot}
                  onSelectCopySlot={(bal) => openCopySlot(bal)}
                  onSelectMaster={openMaster}
                />
              </div>

              {/* CENTER DECK: Core Orb + Embedded Live Gold Performance Chart */}
              <div className="flex flex-col gap-4 xl:col-span-6">
                <div className="flex flex-col items-center justify-between gap-4 rounded-lg border border-slate-800/90 bg-[#050a18]/90 px-4 py-3 sm:flex-row">
                  <div className="flex items-center gap-4">
                    <CoreOrb compact statusLabel="RESPONDING" />
                    <div>
                      <div className="font-mono-num text-[10px] uppercase text-sky-400">
                        PROPRIETARY GOLD ENGINE
                      </div>
                      <h2 className="text-balance text-lg font-bold text-white">
                        PGT Gargantuan · XAUUSD Results
                      </h2>
                      <p className="text-pretty text-xs text-slate-400">
                        Series accumulation with CloseBy settlement reduces exit slippage during peak gold volatility.
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono-num">
                    <div className="text-[10px] uppercase text-slate-400">Net Realized</div>
                    <div className="text-lg font-bold text-emerald-400">
                      {formatUsd(s.netRealizedProfit, true)}
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800/90 bg-[#050a16]/90 p-3.5 sm:p-4">
                  <GoldPerformanceChart data={telemetry} />
                </div>
              </div>

              {/* RIGHT RAIL: QuantGPT "Brief Me" + Live Execution Tape */}
              <div className="xl:col-span-3">
                <QuantGptRail
                  brief={brief}
                  loading={briefLoading}
                  onRefresh={fetchQuantBrief}
                  recentExecutions={telemetry.recentExecutions}
                />
              </div>
            </div>

            {/* Bottom Spatial OS Pill Navigation Dock (modeled on nexus-spatial-os-card-sm.mp4) */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 border-t border-slate-800/80 pt-3.5">
              {[
                { href: '#live-dashboard', label: 'Live Gold Chart' },
                { href: '#copy-slots', label: 'Copy Slots ($1,000)' },
                { href: '#master-tier', label: 'Master $150K ($1M Account)' },
                { href: '#brokers', label: 'Preferred Brokers' },
                { href: '#api-architecture', label: 'API & Lot Scaling' },
                { href: '#disclaimers', label: 'Risk Disclaimers' },
              ].map((pill) => (
                <a
                  key={pill.href}
                  href={pill.href}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-950/90 px-3 py-1 text-xs font-medium text-slate-300 transition-colors duration-150 hover:border-amber-400/50 hover:text-amber-200"
                >
                  <span className="size-1.5 rounded-full bg-sky-400" aria-hidden="true" />
                  <span>{pill.label}</span>
                </a>
              ))}
            </div>
          </SpatialFrame>
        </section>

        {/* SECTION 2: COPY SLOT TIERS ($1,000 ACCESS + 70/30, 80/20, 90/10 SPLITS) */}
        <CopySlotTiers onSelectTier={handleSelectTier} />

        {/* SECTION 3: $150,000 MASTER LEVEL CLONE EXPERTS ($1M FREE TRADELOCKER ACCOUNT) */}
        <MasterVaultSection onOpenMasterCheckout={openMaster} />

        {/* SECTION 4: PREFERRED BROKERS EMBEDDED IFRAME HUB */}
        <BrokerIframeHub onConnectBroker={handleConnectBroker} />

        {/* SECTION 5: EDITORIAL SHOWCASE — API ARCHITECTURE & MECHANICS */}
        <section id="api-architecture" className="scroll-mt-24 py-14">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <p className="font-mono-num text-xs font-semibold uppercase text-sky-400">
                CONNECT ONCE · AUTOMATED PROPORTIONAL SCALING
              </p>
              <h2 className="text-balance mt-2 text-3xl font-bold text-white sm:text-4xl">
                Connect your account once. Every lot scales live.
              </h2>
              <p className="text-pretty mt-3 text-sm leading-relaxed text-slate-300">
                PGT Gargantuan runs a continuous hedged trailing stop-and-reverse loop on XAUUSD and settles opposing series together via CloseBy. Instead of manually sizing trades, our server-side API bridges read your live balance in real time and scale base and flip lots proportionally against the active live master account.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3 lg:col-span-7">
              <SpatialFrame accent="cyan" innerClassName="h-full p-4">
                <Cpu className="size-5 text-sky-400" aria-hidden="true" />
                <h3 className="mt-3 text-sm font-bold text-white">MetaApi.cloud</h3>
                <p className="text-pretty mt-1.5 text-xs leading-relaxed text-slate-400">
                  Streams live PGT Gargantuan master equity and mirrors executions to Fyntura FX (MT4) and GatesFX (MT5) using CopyFactory balance-proportional scaling.
                </p>
              </SpatialFrame>

              <SpatialFrame accent="gold" innerClassName="h-full p-4">
                <Layers className="size-5 text-amber-400" aria-hidden="true" />
                <h3 className="mt-3 text-sm font-bold text-white">TradeLocker API</h3>
                <p className="text-pretty mt-1.5 text-xs leading-relaxed text-slate-400">
                  Direct JWT execution bridge to HeroFX and $1M Master TradeLocker accounts with real-time lot scaling and automated 10% total-loss circuit breaker protection.
                </p>
              </SpatialFrame>

              <SpatialFrame accent="cyan" innerClassName="h-full p-4">
                <Activity className="size-5 text-emerald-400" aria-hidden="true" />
                <h3 className="mt-3 text-sm font-bold text-white">QuantGPT MCP</h3>
                <p className="text-pretty mt-1.5 text-xs leading-relaxed text-slate-400">
                  Server-side quantitative macro intelligence feeding the live “Brief Me” volatility panel with concise session briefings and market regime telemetry.
                </p>
              </SpatialFrame>
            </div>
          </div>
        </section>

        {/* FOOTER & FULL RISK / PERFORMANCE / 10% LOSS DISCLAIMERS */}
        <footer id="disclaimers" className="scroll-mt-24 border-t border-slate-800/90 pt-10 pb-8">
          <div className="rounded-lg border border-slate-800 bg-[#050a16] p-5">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-400" aria-hidden="true" />
              <div className="space-y-2 text-xs leading-relaxed text-slate-400">
                <h3 className="font-mono-num text-xs font-semibold uppercase text-amber-300">
                  Performance, Execution &amp; Master 10% Account Closure Disclaimers
                </h3>
                <p className="text-pretty">
                  <strong className="text-slate-200">General Risk &amp; Performance Disclaimer:</strong> Trading spot gold (XAUUSD), forex, and leveraged CFDs carries a high level of risk and may not be suitable for all investors. Displayed PGT Gargantuan historical and live telemetry examples were achieved under high market volatility with dynamic lot sizing and specific broker execution conditions. Live results will differ based on liquidity, broker spreads, stop-order slippage, and market regime. Past or simulated performance is not indicative of future results.
                </p>
                <p className="text-pretty">
                  <strong className="text-slate-200">Hedged Series Drawdown Note:</strong> PGT Gargantuan operates with offsetting hedged trading series closed together via CloseBy. Balance drawdown displayed in terminal statements may differ materially from intraday floating equity drawdown.
                </p>
                <p className="text-pretty">
                  <strong className="text-slate-200">Master Level ($150,000) Free $1,000,000 TradeLocker Account 10% Total-Loss Rule:</strong> The complimentary $1,000,000 TradeLocker account linked to PGT Gargantuan allows 100% profit retention subject to an absolute initial 10% total-loss cap ($900,000 hard equity floor). Reaching a 10% cumulative loss triggers automatic TradeLocker API liquidation and permanent account closure.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <div className="flex items-center gap-3">
              <span>© {new Date().getFullYear()} ProfitGainTraders (profitgaintraders.com) · PGT Gargantuan</span>
              <a href="/admin" className="font-mono-num text-slate-500 hover:text-amber-300">
                Admin Dashboard
              </a>
            </div>
            <div className="font-mono-num">
              Preferred Partners: Fyntura FX (MT4) · GatesFX (MT5) · HeroFX (TradeLocker)
            </div>
          </div>
        </footer>
      </main>

      {/* High-End Built-In Payment + Post-Payment MT4 / MT5 / TradeLocker Onboarding Modal */}
      <CheckoutOnboardingModal
        open={Boolean(modalConfig)}
        config={modalConfig}
        masterBaseLot={s.masterBaseLot}
        onClose={() => setModalConfig(null)}
      />
    </div>
  );
}
