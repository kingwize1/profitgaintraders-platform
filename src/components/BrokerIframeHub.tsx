import React, { useState, useEffect } from 'react';
import { ExternalLink, Copy, Check, RotateCw, Shield } from 'lucide-react';
import { PREFERRED_BROKERS, type BrokerConfig } from '../data/config';
import { SpatialFrame } from './SpatialFrame';
import { cn } from '../lib/cn';
import { trackEvent } from '../lib/tracker';

interface BrokerIframeHubProps {
  onConnectBroker: (broker: BrokerConfig) => void;
}

export function BrokerIframeHub({ onConnectBroker }: BrokerIframeHubProps) {
  const [brokers, setBrokers] = useState<BrokerConfig[]>(PREFERRED_BROKERS);
  const [selectedId, setSelectedId] = useState<BrokerConfig['id']>('herofx');
  const [iframeKey, setIframeKey] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/brokers')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.brokers?.length) setBrokers(d.brokers);
      })
      .catch(() => {});
  }, []);

  const active = brokers.find((b) => b.id === selectedId) || brokers[0];

  const handleCopy = async (url: string, id: string) => {
    trackEvent('broker_link_copy', { broker: active.name, platform: active.platform });
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard fallback ignored silently
    }
  };

  return (
    <section id="brokers" className="scroll-mt-24 py-14">
      <div className="mb-8 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="font-mono-num text-xs font-semibold uppercase text-sky-400">
            PREFERRED BROKER PORTAL · EMBEDDED SIGNUP
          </p>
          <h2 className="text-balance mt-1.5 text-3xl font-bold text-white sm:text-4xl">
            One preferred broker per platform. Open your account right here.
          </h2>
          <p className="text-pretty mt-2 max-w-2xl text-sm text-slate-300">
            Choose MT4 (Fyntura FX), MT5 (GatesFX), or TradeLocker (HeroFX) to qualify for 80/20 and 90/10 preferred-broker splits with direct API execution.
          </p>
        </div>

        {/* Platform Switcher */}
        <div role="tablist" aria-label="Preferred broker platforms" className="flex flex-wrap gap-2">
          {brokers.map((broker) => (
            <button
              key={broker.id}
              type="button"
              role="tab"
              aria-selected={selectedId === broker.id}
              onClick={() => {
                setSelectedId(broker.id);
                trackEvent('broker_tab_switch', { broker: broker.name, platform: broker.platform });
              }}
              className={cn(
                'flex items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400',
                selectedId === broker.id
                  ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                  : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:text-white'
              )}
            >
              <span className="font-mono-num rounded bg-slate-900 px-1.5 py-0.5 text-[10px] text-sky-300">
                {broker.platform}
              </span>
              <span>{broker.name}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Specs & Setup Checklist */}
        <div className="flex flex-col gap-4 lg:col-span-4">
          <div className="rounded-lg border border-slate-800/90 bg-[#070d1c]/90 p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-num text-xs font-semibold uppercase text-amber-300">
                {active.badge}
              </span>
              <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono-num text-[10px] text-sky-300">
                {active.platform}
              </span>
            </div>

            <h3 className="mt-2 text-2xl font-bold text-white">{active.name}</h3>
            <p className="mt-1 font-mono-num text-xs text-slate-400">{active.apiBridge}</p>

            <div className="mt-4 space-y-2 border-y border-slate-800 py-3 font-mono-num text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Account Spec</span>
                <span className="text-slate-100">{active.accountType}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Target Leverage</span>
                <span className="text-amber-300">{active.recommendedLeverage}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Traded Symbol</span>
                <span className="text-emerald-400">{active.instrument}</span>
              </div>
            </div>

            <ol className="mt-4 space-y-2.5">
              {active.setupSteps.map((step, i) => (
                <li key={step} className="flex items-start gap-2.5 text-xs text-slate-300">
                  <span className="font-mono-num flex size-5 shrink-0 items-center justify-center rounded border border-slate-700 bg-slate-900 text-[10px] font-semibold text-amber-300">
                    {i + 1}
                  </span>
                  <span className="leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>

            <div className="mt-5 flex flex-col gap-2">
              <a
                href={active.referralUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackEvent('broker_link_click', { broker: active.name, platform: active.platform, placement: 'sidebar_cta' })}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-amber-400 px-3.5 py-2.5 text-xs font-bold text-slate-950 transition-colors duration-150 hover:bg-amber-300"
              >
                <span>Open {active.name} Partner Signup</span>
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => onConnectBroker(active)}
                className="flex w-full items-center justify-center gap-2 rounded-md border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors duration-150 hover:border-sky-400/60 hover:text-sky-300"
              >
                <span>Already Funded? Connect {active.platform} Login</span>
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-slate-950/70 p-4 text-xs text-slate-400">
            <div className="mb-1 flex items-center gap-1.5 font-medium text-slate-200">
              <Shield className="size-3.5 text-sky-400" aria-hidden="true" />
              <span>Partner Attribution Preserved</span>
            </div>
            <p className="text-pretty leading-relaxed">
              Opening your account via the embedded portal or partner link below tags your account automatically for preferred 80/20 and 90/10 profit splits.
            </p>
          </div>
        </div>

        {/* Right Gold-Bracketed Spatial Iframe Viewport */}
        <div className="lg:col-span-8">
          <SpatialFrame accent="gold" innerClassName="overflow-hidden">
            {/* Embedded Browser Chrome Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#050a16] px-3 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex items-center gap-1" aria-hidden="true">
                  <span className="size-2.5 rounded-full bg-slate-700" />
                  <span className="size-2.5 rounded-full bg-slate-700" />
                  <span className="size-2.5 rounded-full bg-amber-400/80" />
                </div>
                <div className="font-mono-num truncate rounded border border-slate-800 bg-slate-950 px-2.5 py-1 text-[11px] text-slate-300">
                  {active.referralUrl}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIframeKey((k) => k + 1)}
                  aria-label="Reload broker signup frame"
                  className="flex size-7 items-center justify-center rounded border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600 hover:text-white"
                >
                  <RotateCw className="size-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(active.referralUrl, active.id)}
                  aria-label="Copy broker referral link"
                  className="flex items-center gap-1 rounded border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] text-slate-300 hover:border-slate-600 hover:text-white"
                >
                  {copiedId === active.id ? (
                    <>
                      <Check className="size-3 text-emerald-400" aria-hidden="true" />
                      <span className="text-emerald-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="size-3" aria-hidden="true" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
                <a
                  href={active.referralUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackEvent('broker_link_click', { broker: active.name, platform: active.platform, placement: 'toolbar_full_window' })}
                  className="flex items-center gap-1 rounded border border-amber-400/50 bg-amber-400/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-400/20"
                >
                  <span>Full Window</span>
                  <ExternalLink className="size-3" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Live Broker Iframe Display */}
            <div className="relative h-[540px] w-full bg-[#03060d]">
              <iframe
                key={`${active.id}-${iframeKey}`}
                src={active.referralUrl}
                title={`${active.name} (${active.platform}) Partner Account Signup`}
                className="h-full w-full border-0 bg-white"
                sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"
                referrerPolicy="no-referrer-when-downgrade"
              />
              {/* Bottom non-intrusive fallback banner in case broker sends X-Frame-Options: DENY */}
              <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-[#050a16]/95 px-3 py-2 text-[11px] text-slate-300">
                <span>
                  If {active.name}&apos;s security policy blocks inline framing in your browser, launch the verified partner portal directly:
                </span>
                <a
                  href={active.referralUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono-num inline-flex items-center gap-1 font-semibold text-amber-300 underline-offset-2 hover:underline"
                >
                  <span>Open {active.name} ({active.platform})</span>
                  <ExternalLink className="size-3" aria-hidden="true" />
                </a>
              </div>
            </div>
          </SpatialFrame>
        </div>
      </div>
    </section>
  );
}
