import React, { useState, useEffect } from 'react';
import { X, Lock, CreditCard, Landmark, Coins, CheckCircle2, AlertTriangle, Server } from 'lucide-react';
import { PREFERRED_BROKERS, computeScaledLots, type BrokerConfig } from '../data/config';
import { SpatialFrame } from './SpatialFrame';
import { cn, formatUsd } from '../lib/cn';

export interface CheckoutModalConfig {
  mode: 'copy_slot' | 'master';
  initialBalance?: number;
  initialPlatform?: 'MT4' | 'MT5' | 'TradeLocker';
}

interface CheckoutOnboardingModalProps {
  open: boolean;
  config: CheckoutModalConfig | null;
  masterBaseLot: number;
  onClose: () => void;
}

type Step = 'checkout' | 'credentials' | 'connected';
type PayMethod = 'card' | 'crypto' | 'wire';

export function CheckoutOnboardingModal({
  open,
  config,
  masterBaseLot,
  onClose,
}: CheckoutOnboardingModalProps) {
  const isMaster = config?.mode === 'master';
  const [step, setStep] = useState<Step>('checkout');
  const [payMethod, setPayMethod] = useState<PayMethod>('card');

  // Step 1/2 fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [cardLast4, setCardLast4] = useState('');
  const [acceptedRisk, setAcceptedRisk] = useState(false);
  const [acceptedMasterLoss, setAcceptedMasterLoss] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Step 3: Post-payment credential vault
  const [platform, setPlatform] = useState<'MT4' | 'MT5' | 'TradeLocker'>('TradeLocker');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [server, setServer] = useState('');
  const [accountBalance, setAccountBalance] = useState('10000');
  const [connectionResult, setConnectionResult] = useState<Record<string, any> | null>(null);

  useEffect(() => {
    if (!open || !config) return;
    setStep('checkout');
    setErrorMsg(null);
    setConnectionResult(null);
    setSessionId(null);
    setAcceptedRisk(false);
    setAcceptedMasterLoss(false);
    setAccountBalance(String(config.mode === 'master' ? 1000000 : config.initialBalance || 10000));
    setPlatform(config.mode === 'master' ? 'TradeLocker' : config.initialPlatform || 'MT5');
  }, [open, config]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !config) return null;

  const selectedBroker: BrokerConfig =
    PREFERRED_BROKERS.find((b) => b.platform === platform) || PREFERRED_BROKERS[2];

  const numericBal = isMaster
    ? 1000000
    : Math.max(1000, Number(accountBalance.replace(/[^0-9.]/g, '')) || 1000);
  const scaled = computeScaledLots(numericBal, masterBaseLot, isMaster);
  const priceUsd = isMaster ? 150000 : 1000;

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!fullName.trim()) {
      setErrorMsg('Enter your full name to register this allocation.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setErrorMsg('Enter a valid email address for receipts and API vault credentials.');
      return;
    }
    if (!acceptedRisk) {
      setErrorMsg('Acknowledge the trading performance & risk disclaimer to continue.');
      return;
    }
    if (isMaster && !acceptedMasterLoss) {
      setErrorMsg('Acknowledge the 10% total-loss account closure rule for the $1M Master TradeLocker allocation.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/checkout/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan: isMaster ? 'master' : 'copy_slot',
          paymentMethod: payMethod,
          fullName: fullName.trim(),
          email: email.trim(),
          acceptedDisclaimer: acceptedRisk,
          acceptedMasterLossRule: isMaster ? acceptedMasterLoss : true,
        }),
      });
      const data = (await res.json()) as Record<string, any>;
      if (!res.ok) {
        setErrorMsg(data.error || 'Checkout validation failed.');
      } else {
        setSessionId(data.sessionId);
        setStep('credentials');
      }
    } catch {
      setErrorMsg('Network error reaching payment session endpoint.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!login.trim() || !password || !server.trim()) {
      setErrorMsg('Enter your account login/email, trading password, and broker server name.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/subscribers/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          platform: platform.toUpperCase(),
          broker: selectedBroker.name,
          login: login.trim(),
          password,
          server: server.trim(),
          balance: numericBal,
          isMasterClone: isMaster,
        }),
      });
      const data = (await res.json()) as Record<string, any>;
      if (!res.ok) {
        setErrorMsg(data.error || 'Unable to register broker credentials.');
      } else {
        setConnectionResult(data);
        setStep('connected');
      }
    } catch {
      setErrorMsg('Network error connecting to API bridge.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pgt-checkout-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto">
        <SpatialFrame accent="gold" innerClassName="bg-[#060c1a] p-5 sm:p-6">
          {/* Modal Header */}
          <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div className="font-mono-num text-[11px] font-semibold uppercase text-sky-400">
                {isMaster
                  ? 'MASTER LEVEL CLONE VAULT · $1M TRADELOCKER'
                  : 'PGT GARGANTUAN · COPY SLOT CHECKOUT & API VAULT'}
              </div>
              <h2 id="pgt-checkout-title" className="text-balance mt-1 text-xl font-bold text-white sm:text-2xl">
                {step === 'checkout' && (isMaster ? 'Activate $150,000 Master Access' : 'Purchase $1,000 Copy Slot')}
                {step === 'credentials' && 'Connect MT4, MT5, or TradeLocker Login'}
                {step === 'connected' && 'API Execution Link Registered'}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close checkout dialog"
              className="flex size-8 items-center justify-center rounded-md border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600 hover:text-white"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          {/* Step Indicator */}
          <div className="mt-4 flex items-center gap-2 font-mono-num text-[11px]">
            {(
              [
                { id: 'checkout', label: '1. Built-In Payment' },
                { id: 'credentials', label: '2. Broker Login & Lot Sync' },
                { id: 'connected', label: '3. Active Status' },
              ] as const
            ).map((s) => (
              <span
                key={s.id}
                className={cn(
                  'rounded border px-2 py-1',
                  step === s.id
                    ? 'border-amber-400/60 bg-amber-400/15 text-amber-300'
                    : 'border-slate-800 bg-slate-950 text-slate-500'
                )}
              >
                {s.label}
              </span>
            ))}
          </div>

          {/* STEP 1: BUILT-IN PAYMENT GATEWAY */}
          {step === 'checkout' && (
            <form onSubmit={handleCheckoutSubmit} className="mt-5 space-y-4" data-payment-adapter="ready">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/90 p-3.5">
                <div>
                  <div className="text-xs font-semibold text-white">
                    {isMaster
                      ? 'Master Clone Access + Free $1,000,000 TradeLocker Account'
                      : `PGT Gargantuan Copy Slot (${scaled.userSplit}/${scaled.pgtSplit} Split Tier)`}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {isMaster
                      ? 'Unlimited PGT Gargantuan connection · 100% profit retention · 10% total-loss closure rule'
                      : 'Unlocks MT4, MT5, or TradeLocker credential vault with real-time API lot scaling'}
                  </div>
                </div>
                <div className="font-mono-num text-xl font-bold text-amber-300">
                  {formatUsd(priceUsd)}
                </div>
              </div>

              {/* Payment Method Tabs */}
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'card', label: 'Card / Apple Pay', icon: CreditCard },
                    { id: 'crypto', label: 'USDC / USDT', icon: Coins },
                    { id: 'wire', label: 'Bank Wire', icon: Landmark },
                  ] as const
                ).map((pm) => {
                  const Icon = pm.icon;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPayMethod(pm.id)}
                      className={cn(
                        'flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors duration-150',
                        payMethod === pm.id
                          ? 'border-amber-400/70 bg-amber-400/15 text-amber-200'
                          : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      )}
                    >
                      <Icon className="size-3.5" aria-hidden="true" />
                      <span>{pm.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="pgt-name" className="mb-1 block text-xs font-medium text-slate-300">
                    Full Name
                  </label>
                  <input
                    id="pgt-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Mercer"
                    className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="pgt-email" className="mb-1 block text-xs font-medium text-slate-300">
                    Billing &amp; Portal Email
                  </label>
                  <input
                    id="pgt-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="trader@domain.com"
                    className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              {payMethod === 'card' && (
                <div className="rounded-md border border-slate-800 bg-slate-950/80 p-3.5">
                  <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
                    <span>Payment Processor Slot (Ready for Stripe / Merchant Key)</span>
                    <span className="font-mono-num text-emerald-400">TLS 1.3</span>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={cardLast4}
                    onChange={(e) => setCardLast4(e.target.value)}
                    placeholder="Card reference or processor token (wired on merchant activation)"
                    className="font-mono-num w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
                  />
                </div>
              )}

              {payMethod === 'crypto' && (
                <div className="rounded-md border border-slate-800 bg-slate-950/80 p-3.5 text-xs text-slate-300">
                  <div className="font-mono-num text-[11px] uppercase text-amber-300">
                    USDC / USDT Settlement Ready
                  </div>
                  <p className="mt-1 text-slate-400">
                    Wire your Coinbase Commerce, NOWPayments, or institutional ERC-20/TRC-20 settlement webhook directly to <code className="text-sky-300">/api/checkout/session</code>.
                  </p>
                </div>
              )}

              {payMethod === 'wire' && (
                <div className="rounded-md border border-slate-800 bg-slate-950/80 p-3.5 text-xs text-slate-300">
                  <div className="font-mono-num text-[11px] uppercase text-amber-300">
                    Institutional Wire Instructions
                  </div>
                  <p className="mt-1 text-slate-400">
                    Generates a dedicated wire reference ID and immediately reserves your slot queue while settlement clears.
                  </p>
                </div>
              )}

              {/* Mandatory Disclaimers */}
              <div className="space-y-2.5 rounded-md border border-slate-800 bg-[#040814] p-3.5 text-xs">
                <label className="flex cursor-pointer items-start gap-2.5 text-slate-300">
                  <input
                    type="checkbox"
                    checked={acceptedRisk}
                    onChange={(e) => setAcceptedRisk(e.target.checked)}
                    className="mt-0.5 size-4 rounded border-slate-600 bg-slate-900 accent-amber-400"
                  />
                  <span>
                    I understand that trading XAUUSD and leveraged CFDs involves substantial risk of loss, historical or demo performance does not guarantee future live results, and broker execution/slippage varies across live accounts.
                  </span>
                </label>

                {isMaster && (
                  <label className="flex cursor-pointer items-start gap-2.5 text-amber-200">
                    <input
                      type="checkbox"
                      checked={acceptedMasterLoss}
                      onChange={(e) => setAcceptedMasterLoss(e.target.checked)}
                      className="mt-0.5 size-4 rounded border-amber-500 bg-slate-900 accent-amber-400"
                    />
                    <span>
                      <strong>Master 10% Total-Loss Account Closure Acknowledgment:</strong> I understand the complimentary $1,000,000 TradeLocker account enforces an automated 10% hard drawdown limit ($900,000 equity floor), upon which all trades flatten and the account closes permanently.
                    </span>
                  </label>
                )}
              </div>

              {errorMsg && (
                <div role="alert" className="flex items-center gap-2 rounded-md border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
                  <AlertTriangle className="size-4 shrink-0 text-rose-400" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-amber-400 px-4 py-3 text-sm font-bold text-slate-950 transition-colors duration-150 hover:bg-amber-300 disabled:opacity-60"
              >
                <Lock className="size-4" aria-hidden="true" />
                <span>
                  {submitting
                    ? 'Creating Allocation Session...'
                    : `Continue to Credential Vault (${formatUsd(priceUsd)})`}
                </span>
              </button>
            </form>
          )}

          {/* STEP 2: POST-PAYMENT BROKER CREDENTIAL VAULT */}
          {step === 'credentials' && (
            <form onSubmit={handleConnectSubmit} className="mt-5 space-y-4">
              <div className="rounded-md border border-emerald-500/30 bg-emerald-950/25 px-3.5 py-2.5 font-mono-num text-xs text-emerald-300">
                Session Reserved: <strong>{sessionId}</strong> — Enter your trading credentials below to link PGT Gargantuan with live proportional lot scaling.
              </div>

              {/* Platform Selector */}
              <div className="grid grid-cols-3 gap-2">
                {(['MT4', 'MT5', 'TradeLocker'] as const).map((p) => {
                  const lockedToTL = isMaster && p !== 'TradeLocker';
                  return (
                    <button
                      key={p}
                      type="button"
                      disabled={lockedToTL}
                      onClick={() => setPlatform(p)}
                      className={cn(
                        'rounded-md border px-3 py-2 text-xs font-semibold transition-colors duration-150',
                        platform === p
                          ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                          : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700',
                        lockedToTL && 'cursor-not-allowed opacity-35'
                      )}
                    >
                      {p} · {PREFERRED_BROKERS.find((b) => b.platform === p)?.name}
                    </button>
                  );
                })}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="cred-login" className="mb-1 block text-xs font-medium text-slate-300">
                    {platform === 'TradeLocker' ? 'TradeLocker Email' : `${platform} Account Login`}
                  </label>
                  <input
                    id="cred-login"
                    type="text"
                    required
                    value={login}
                    onChange={(e) => setLogin(e.target.value)}
                    placeholder={platform === 'TradeLocker' ? 'you@email.com' : 'e.g. 504821'}
                    className="font-mono-num w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="cred-password" className="mb-1 block text-xs font-medium text-slate-300">
                    Trading Password
                  </label>
                  <input
                    id="cred-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Account password"
                    className="font-mono-num w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="cred-server" className="mb-1 block text-xs font-medium text-slate-300">
                    Broker Server Name
                  </label>
                  <input
                    id="cred-server"
                    type="text"
                    required
                    value={server}
                    onChange={(e) => setServer(e.target.value)}
                    placeholder={
                      platform === 'TradeLocker'
                        ? 'HEROFX-LIVE'
                        : platform === 'MT5'
                          ? 'GatesFX-Live'
                          : 'Fyntura-Live'
                    }
                    className="font-mono-num w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="cred-balance" className="mb-1 block text-xs font-medium text-slate-300">
                    Account Balance (USD)
                  </label>
                  <input
                    id="cred-balance"
                    type="text"
                    inputMode="decimal"
                    disabled={isMaster}
                    value={accountBalance}
                    onChange={(e) => setAccountBalance(e.target.value)}
                    className="font-mono-num w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Live Lot-Scaling Preview */}
              <div className="grid grid-cols-3 gap-2 rounded-md border border-slate-800 bg-[#040814] p-3 font-mono-num text-xs">
                <div>
                  <div className="text-[10px] uppercase text-slate-400">API Base Lot</div>
                  <div className="text-sm font-bold text-amber-300">{scaled.baseLot.toFixed(2)} lots</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">API Flip Lot</div>
                  <div className="text-sm font-bold text-sky-300">{scaled.flipLot.toFixed(2)} lots</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Your Split</div>
                  <div className="text-sm font-bold text-emerald-400">
                    {scaled.userSplit}/{scaled.pgtSplit}
                  </div>
                </div>
              </div>

              {errorMsg && (
                <div role="alert" className="flex items-center gap-2 rounded-md border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
                  <AlertTriangle className="size-4 shrink-0 text-rose-400" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-amber-400 px-4 py-3 text-sm font-bold text-slate-950 transition-colors duration-150 hover:bg-amber-300 disabled:opacity-60"
              >
                <Server className="size-4" aria-hidden="true" />
                <span>
                  {submitting
                    ? 'Connecting via API Bridge...'
                    : `Connect ${platform} Account (${selectedBroker.name})`}
                </span>
              </button>
            </form>
          )}

          {/* STEP 3: CONNECTED CONFIRMATION */}
          {step === 'connected' && connectionResult && (
            <div className="mt-5 space-y-4">
              <div className="flex items-start gap-3 rounded-lg border border-emerald-500/40 bg-emerald-950/25 p-4">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-400" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Connection ID: {connectionResult.connectionId}
                  </h3>
                  <p className="mt-1 text-xs text-emerald-200/90">{connectionResult.bridgeMessage}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 rounded-md border border-slate-800 bg-[#040814] p-4 font-mono-num text-xs">
                <div>
                  <span className="text-slate-400">Platform / Broker</span>
                  <div className="font-semibold text-white">
                    {connectionResult.platform} · {connectionResult.broker}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Bridge Status</span>
                  <div className="font-semibold text-sky-300">{connectionResult.bridgeStatus}</div>
                </div>
                <div>
                  <span className="text-slate-400">Auto-Scaled Lot (L / 2L)</span>
                  <div className="font-semibold text-amber-300">
                    {connectionResult.lotScaling?.baseLot?.toFixed(2)} /{' '}
                    {connectionResult.lotScaling?.flipLot?.toFixed(2)} lots
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Performance Split</span>
                  <div className="font-semibold text-emerald-400">
                    {connectionResult.lotScaling?.userSplit}% User / {connectionResult.lotScaling?.pgtSplit}% PGT
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-md border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Return to Live PGT Gargantuan Dashboard
              </button>
            </div>
          )}
        </SpatialFrame>
      </div>
    </div>
  );
}
