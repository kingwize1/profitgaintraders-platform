import React, { useState, useEffect, useCallback } from 'react';
import {
  Lock,
  RefreshCw,
  Trash2,
  Download,
  Copy,
  Check,
  ArrowLeft,
  Activity,
  Users,
  MousePointerClick,
  CreditCard,
  Globe,
  Sliders,
  Layers,
  Plus,
  Save,
  Pause,
  Play,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { SpatialFrame } from './SpatialFrame';
import { cn, formatUsd } from '../lib/cn';

interface TrackedEvent {
  id: string;
  sessionId: string;
  event: string;
  ip: string;
  country: string;
  city: string;
  region: string;
  org: string;
  userAgent: string;
  referrer: string;
  path: string;
  viewport: string;
  utm: Record<string, string>;
  metadata: Record<string, unknown>;
  timestamp: string;
}

interface TrackedUserSummary {
  sessionId: string;
  ip: string;
  country: string;
  city: string;
  org: string;
  firstSeen: string;
  lastSeen: string;
  eventCount: number;
  events: string[];
  brokersTouched: string[];
  email: string;
  fullName: string;
  referrer: string;
  userAgent: string;
}

interface AdminTelemetryResponse {
  ok: boolean;
  adminEmail?: string;
  storage: string;
  totals: {
    events: number;
    uniqueSessions: number;
    uniqueIps: number;
    pixelHits: number;
    brokerClicks: number;
    checkoutStarts: number;
    checkoutCompleted: number;
    brokerConnections: number;
  };
  byEvent: Record<string, number>;
  byCountry: Record<string, number>;
  byBroker: Record<string, number>;
  users: TrackedUserSummary[];
  events: TrackedEvent[];
}

interface CopySlotRecord {
  id: string;
  sessionId: string;
  plan: 'copy_slot' | 'master';
  fullName: string;
  email: string;
  paymentMethod: string;
  amountPaidUsd: number;
  status: 'PENDING_CREDENTIALS' | 'ACTIVE' | 'PAUSED' | 'CLOSED_10PCT_LOSS';
  platform: 'MT4' | 'MT5' | 'TRADELOCKER' | '';
  broker: string;
  login: string;
  server: string;
  accountBalance: number;
  baseLot: number;
  flipLot: number;
  lotMultiplierOverride: number;
  userSplitPct: number;
  pgtSplitPct: number;
  bridgeStatus: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

interface MasterSettings {
  algorithmName: string;
  instrument: string;
  magicNumber: number;
  masterBalanceDisplay: number;
  masterEquityDisplay: number;
  masterBaseLot: number;
  masterFlipLot: number;
  leverage: string;
  trailTimeframe: string;
  trailLookbackBars: number;
  trailMultiplier: number;
  minTrailPoints: number;
  trailStepPoints: number;
  maxOpenPositionsBeforeCloseBy: number;
  sessionStartHour: number;
  sessionEndHour: number;
  maxSpreadPoints: number;
  balancePer001Lot: number;
  globalLotMultiplier: number;
  maxBaseLotCap: number;
  copySlotPriceUsd: number;
  tier1SplitUser: number;
  tier2SplitUser: number;
  tier3SplitUser: number;
  masterPriceUsd: number;
  masterFreeAccountSizeUsd: number;
  masterSplitUser: number;
  masterMaxLossPct: number;
  masterAutoFlattenOnBreach: boolean;
  fynturaReferralUrl: string;
  gatesfxReferralUrl: string;
  herofxReferralUrl: string;
  metaApiRegion: string;
  metaApiMasterAccountId: string;
  metaApiCopyFactoryStrategyId: string;
  tradeLockerEnv: 'live' | 'demo';
  quantGptMcpUrl: string;
  copyTradingEnabled: boolean;
  updatedAt: string;
}

type AdminTab = 'tracking' | 'users' | 'slots' | 'master';

const TOKEN_STORAGE = 'pgt_admin_token_v2';
const EMAIL_STORAGE = 'pgt_admin_email_v2';

export function AdminDashboard() {
  const [token, setToken] = useState<string>(() => {
    try {
      return sessionStorage.getItem(TOKEN_STORAGE) || '';
    } catch {
      return '';
    }
  });
  const [adminEmail, setAdminEmail] = useState<string>(() => {
    try {
      return sessionStorage.getItem(EMAIL_STORAGE) || '';
    } catch {
      return '';
    }
  });

  // Login form
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Dashboard state
  const [tab, setTab] = useState<AdminTab>('tracking');
  const [telemetry, setTelemetry] = useState<AdminTelemetryResponse | null>(null);
  const [slots, setSlots] = useState<CopySlotRecord[]>([]);
  const [settings, setSettings] = useState<MasterSettings | null>(null);
  const [secretsStatus, setSecretsStatus] = useState<Record<string, boolean>>({});
  const [secretsPreview, setSecretsPreview] = useState<Record<string, string>>({});
  const [apiKeyInputs, setApiKeyInputs] = useState({
    metaApiToken: '',
    tradeLockerApiKey: '',
    quantGptApiKey: '',
    stripeSecretKey: '',
  });
  const [apiKeySavedMsg, setApiKeySavedMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [eventFilter, setEventFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);

  // Add New Slot form
  const [showAddSlot, setShowAddSlot] = useState(false);
  const [newSlot, setNewSlot] = useState({
    fullName: '',
    email: '',
    plan: 'copy_slot' as 'copy_slot' | 'master',
    platform: 'TRADELOCKER' as 'MT4' | 'MT5' | 'TRADELOCKER',
    broker: 'HeroFX',
    login: '',
    server: 'HEROFX-LIVE',
    accountBalance: '10000',
    lotMultiplierOverride: '1.0',
  });

  const logout = useCallback(() => {
    setToken('');
    setAdminEmail('');
    setTelemetry(null);
    try {
      sessionStorage.removeItem(TOKEN_STORAGE);
      sessionStorage.removeItem(EMAIL_STORAGE);
    } catch {}
  }, []);

  const loadAll = useCallback(
    async (tok: string) => {
      if (!tok) return;
      setLoading(true);
      try {
        const headers = { 'X-Admin-Token': tok };
        const [telRes, slotsRes, setRes] = await Promise.all([
          fetch('/api/admin/telemetry', { headers }),
          fetch('/api/admin/slots', { headers }),
          fetch('/api/admin/settings', { headers }),
        ]);

        if (telRes.status === 401 || slotsRes.status === 401 || setRes.status === 401) {
          setAuthError('Session expired. Sign in again.');
          logout();
          return;
        }

        if (telRes.ok) setTelemetry((await telRes.json()) as AdminTelemetryResponse);
        if (slotsRes.ok) {
          const sj = (await slotsRes.json()) as { slots: CopySlotRecord[] };
          setSlots(sj.slots || []);
        }
        if (setRes.ok) {
          const stj = (await setRes.json()) as {
            settings: MasterSettings;
            secretsStatus: Record<string, boolean>;
            secretsPreview?: Record<string, string>;
          };
          setSettings((prev) => prev || stj.settings);
          setSecretsStatus(stj.secretsStatus || {});
          setSecretsPreview(stj.secretsPreview || {});
        }
      } catch {
        setAuthError('Unable to reach admin API endpoints.');
      } finally {
        setLoading(false);
      }
    },
    [logout]
  );

  useEffect(() => {
    if (token) loadAll(token);
  }, [token, loadAll]);

  useEffect(() => {
    if (!token || !autoRefresh || tab === 'master') return;
    const id = window.setInterval(() => loadAll(token), 6000);
    return () => window.clearInterval(id);
  }, [token, autoRefresh, tab, loadAll]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailInput.trim(), password: passwordInput }),
      });
      const json = (await res.json()) as { ok?: boolean; token?: string; email?: string; error?: string };
      if (!res.ok || !json.token) {
        setAuthError(json.error || 'Invalid admin credentials.');
      } else {
        try {
          sessionStorage.setItem(TOKEN_STORAGE, json.token);
          sessionStorage.setItem(EMAIL_STORAGE, json.email || emailInput.trim());
        } catch {}
        setAdminEmail(json.email || emailInput.trim());
        setToken(json.token);
      }
    } catch {
      setAuthError('Network error signing into admin portal.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleClearLogs = async () => {
    if (!token) return;
    if (!window.confirm('Clear all stored pixel tracking logs from Cloudflare KV?')) return;
    await fetch('/api/admin/telemetry/clear', {
      method: 'POST',
      headers: { 'X-Admin-Token': token },
    });
    loadAll(token);
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const res = await fetch('/api/admin/slots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Admin-Token': token },
      body: JSON.stringify({
        ...newSlot,
        accountBalance: Number(newSlot.accountBalance) || 10000,
        lotMultiplierOverride: Number(newSlot.lotMultiplierOverride) || 1.0,
      }),
    });
    if (res.ok) {
      const json = (await res.json()) as { slots: CopySlotRecord[] };
      setSlots(json.slots || []);
      setShowAddSlot(false);
      setNewSlot({
        fullName: '',
        email: '',
        plan: 'copy_slot',
        platform: 'TRADELOCKER',
        broker: 'HeroFX',
        login: '',
        server: 'HEROFX-LIVE',
        accountBalance: '10000',
        lotMultiplierOverride: '1.0',
      });
    }
  };

  const handleUpdateSlot = async (id: string, patch: Partial<CopySlotRecord>) => {
    if (!token) return;
    const res = await fetch(`/api/admin/slots/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-Admin-Token': token },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const json = (await res.json()) as { slots: CopySlotRecord[] };
      setSlots(json.slots || []);
    }
  };

  const handleDeleteSlot = async (id: string) => {
    if (!token || !window.confirm('Remove this copy slot record?')) return;
    const res = await fetch(`/api/admin/slots/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'X-Admin-Token': token },
    });
    if (res.ok) {
      const json = (await res.json()) as { slots: CopySlotRecord[] };
      setSlots(json.slots || []);
    }
  };

  const handleSaveApiKeys = async () => {
    if (!token) return;
    setApiKeySavedMsg(null);
    const payload: Record<string, string> = {};
    if (apiKeyInputs.metaApiToken.trim()) payload.metaApiToken = apiKeyInputs.metaApiToken.trim();
    if (apiKeyInputs.tradeLockerApiKey.trim()) payload.tradeLockerApiKey = apiKeyInputs.tradeLockerApiKey.trim();
    if (apiKeyInputs.quantGptApiKey.trim()) payload.quantGptApiKey = apiKeyInputs.quantGptApiKey.trim();
    if (apiKeyInputs.stripeSecretKey.trim()) payload.stripeSecretKey = apiKeyInputs.stripeSecretKey.trim();
    if (Object.keys(payload).length === 0) {
      setApiKeySavedMsg('Paste at least one API key before saving.');
      return;
    }
    const res = await fetch('/api/admin/keys', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Admin-Token': token },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        secretsStatus: Record<string, boolean>;
        secretsPreview: Record<string, string>;
      };
      setSecretsStatus(json.secretsStatus || {});
      setSecretsPreview(json.secretsPreview || {});
      setApiKeyInputs({ metaApiToken: '', tradeLockerApiKey: '', quantGptApiKey: '', stripeSecretKey: '' });
      setApiKeySavedMsg('API keys securely saved server-side in Cloudflare KV and active immediately.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !settings) return;
    setSaveBanner(null);
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Admin-Token': token },
      body: JSON.stringify(settings),
    });
    if (res.ok) {
      const json = (await res.json()) as { settings: MasterSettings };
      setSettings(json.settings);
      setSaveBanner('Master settings saved live to Cloudflare KV and applied across profitgaintraders.com.');
      setTimeout(() => setSaveBanner(null), 5000);
    }
  };

  const handleExportCsv = () => {
    if (!telemetry?.events?.length) return;
    const headers = ['timestamp', 'event', 'sessionId', 'ip', 'country', 'city', 'path', 'referrer', 'metadata'];
    const rows = telemetry.events.map((ev) =>
      [ev.timestamp, ev.event, ev.sessionId, ev.ip, ev.country, ev.city, ev.path, ev.referrer, JSON.stringify(ev.metadata || {})]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pgt-pixel-events-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pixelSnippet = `<img src="https://profitgaintraders.com/pixel/campaign-01" width="1" height="1" alt="" style="display:none" />`;

  // AUTH GATE
  if (!token || !telemetry) {
    return (
      <div className="spatial-void flex min-h-dvh items-center justify-center p-4">
        <div className="w-full max-w-md">
          <SpatialFrame accent="gold" innerClassName="p-6">
            <div className="flex items-center gap-2 font-mono-num text-xs font-semibold uppercase text-sky-400">
              <Lock className="size-4 text-amber-400" aria-hidden="true" />
              <span>PROFITGAINTRADERS · ADMIN COMMAND</span>
            </div>
            <h1 className="mt-2 text-2xl font-bold text-white">Admin Sign In</h1>
            <p className="text-pretty mt-1.5 text-xs text-slate-400">
              Sign in with an authorized administrator email to manage pixel tracking, user sessions, copy slots, and master PGT Gargantuan settings.
            </p>

            <form onSubmit={handleLogin} className="mt-5 space-y-3">
              <div>
                <label htmlFor="adm-email" className="mb-1 block text-xs font-medium text-slate-300">
                  Admin Email
                </label>
                <input
                  id="adm-email"
                  type="email"
                  required
                  autoComplete="username"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="admin@gmail.com"
                  className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="adm-pass" className="mb-1 block text-xs font-medium text-slate-300">
                  Admin Password
                </label>
                <input
                  id="adm-pass"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter admin password"
                  className="font-mono-num w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              {authError && (
                <div role="alert" className="rounded border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-md bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-60"
              >
                {authLoading ? 'Authenticating...' : 'Enter Admin Command Center'}
              </button>
            </form>

            <div className="mt-4 border-t border-slate-800 pt-3">
              <a href="/" className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-amber-300">
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                <span>Back to profitgaintraders.com</span>
              </a>
            </div>
          </SpatialFrame>
        </div>
      </div>
    );
  }

  const eventTypes = ['ALL', ...Object.keys(telemetry.byEvent).sort()];
  const filteredEvents = telemetry.events.filter((ev) => {
    if (eventFilter !== 'ALL' && ev.event !== eventFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = `${ev.event} ${ev.ip} ${ev.country} ${ev.city} ${ev.sessionId} ${ev.path} ${ev.referrer} ${JSON.stringify(ev.metadata)}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const activeSlotsCount = slots.filter((s) => s.status === 'ACTIVE').length;
  const totalManagedCapital = slots.reduce((acc, s) => acc + (s.status === 'ACTIVE' ? s.accountBalance : 0), 0);

  return (
    <div className="spatial-void min-h-dvh px-4 py-6 text-slate-100 sm:px-6">
      <div className="mx-auto max-w-7xl space-y-5">
        {/* Top Admin Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/"
                className="inline-flex items-center gap-1 rounded border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-300 hover:border-amber-400/50 hover:text-amber-300"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                <span>Live Site</span>
              </a>
              <span className="font-mono-num text-xs font-semibold uppercase text-sky-400">
                ADMIN: {adminEmail || telemetry.adminEmail}
              </span>
              <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono-num text-[10px] text-emerald-300">
                {telemetry.storage.toUpperCase()}
              </span>
            </div>
            <h1 className="mt-1.5 text-2xl font-bold text-white sm:text-3xl">
              PGT Gargantuan · Admin Command Center
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className={cn(
                'font-mono-num rounded-md border px-2.5 py-1.5 text-xs',
                autoRefresh
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-slate-700 bg-slate-900 text-slate-400'
              )}
            >
              Live Poll: {autoRefresh ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => loadAll(token)}
              aria-label="Refresh admin data"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:border-amber-400/50"
            >
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} aria-hidden="true" />
              <span>Sync</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300 hover:border-rose-400/50 hover:text-rose-300"
            >
              <LogOut className="size-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div role="tablist" aria-label="Admin sections" className="flex flex-wrap gap-2">
          {(
            [
              { id: 'tracking', label: `Pixel & Events (${telemetry.totals.events})`, icon: Activity },
              { id: 'users', label: `Tracked Users (${telemetry.users.length})`, icon: Users },
              { id: 'slots', label: `Copy Slots (${slots.length})`, icon: Layers },
              { id: 'master', label: 'Master Account & Algorithm Settings', icon: Sliders },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors duration-150',
                  tab === t.id
                    ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                    : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:text-white'
                )}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* GLOBAL SUMMARY KPI STRIP */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: 'Total Pixel Events', value: telemetry.totals.events, icon: Activity, color: 'text-amber-300' },
            { label: 'Unique Users / IPs', value: `${telemetry.totals.uniqueSessions} / ${telemetry.totals.uniqueIps}`, icon: Users, color: 'text-sky-300' },
            { label: 'Broker Partner Clicks', value: telemetry.totals.brokerClicks, icon: MousePointerClick, color: 'text-emerald-400' },
            { label: 'Active Copy Slots', value: `${activeSlotsCount} / ${slots.length}`, icon: Layers, color: 'text-amber-300' },
            { label: 'Active Copied Capital', value: formatUsd(totalManagedCapital, true), icon: CreditCard, color: 'text-emerald-400' },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div key={kpi.label} className="rounded-lg border border-slate-800 bg-[#070d1c]/90 p-3.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>{kpi.label}</span>
                  <Icon className="size-3.5 text-slate-500" aria-hidden="true" />
                </div>
                <div className={cn('font-mono-num mt-1.5 text-xl font-bold', kpi.color)}>
                  {kpi.value}
                </div>
              </div>
            );
          })}
        </div>

        {/* ===================== TAB 1: PIXEL & EVENT STREAM ===================== */}
        {tab === 'tracking' && (
          <div className="space-y-4">
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="rounded-lg border border-slate-800 bg-[#070d1c]/90 p-4">
                <h2 className="font-mono-num text-xs font-semibold uppercase text-sky-400">Broker Partner Clicks</h2>
                <div className="mt-3 space-y-2 font-mono-num text-xs">
                  {['HeroFX', 'Fyntura FX', 'GatesFX'].map((name) => (
                    <div key={name} className="flex items-center justify-between rounded border border-slate-800/80 bg-slate-950 px-3 py-2">
                      <span className="text-slate-200">{name}</span>
                      <span className="font-bold text-amber-300">{telemetry.byBroker[name] || 0}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#070d1c]/90 p-4">
                <h2 className="font-mono-num text-xs font-semibold uppercase text-sky-400">Top Geographies</h2>
                <div className="mt-3 space-y-1.5 font-mono-num text-xs">
                  {Object.entries(telemetry.byCountry)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 5)
                    .map(([c, cnt]) => (
                      <div key={c} className="flex items-center justify-between rounded border border-slate-800/80 bg-slate-950 px-3 py-1.5">
                        <span className="text-slate-200">{c}</span>
                        <span className="text-emerald-400">{cnt}</span>
                      </div>
                    ))}
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#070d1c]/90 p-4">
                <h2 className="font-mono-num text-xs font-semibold uppercase text-amber-300">
                  External 1×1 Pixel Tag (No Discord)
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Embed this pixel anywhere (emails, ads, Telegram) to log opens straight into this dashboard:
                </p>
                <div className="mt-2 rounded border border-slate-800 bg-slate-950 p-2 font-mono-num text-[10px] break-all text-sky-300">
                  {pixelSnippet}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(pixelSnippet);
                      setCopiedSnippet(true);
                      setTimeout(() => setCopiedSnippet(false), 2000);
                    } catch {}
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 rounded border border-amber-400/50 bg-amber-400/10 px-2.5 py-1 text-xs font-semibold text-amber-300"
                >
                  {copiedSnippet ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  <span>{copiedSnippet ? 'Copied' : 'Copy Pixel Tag'}</span>
                </button>
              </div>
            </div>

            <SpatialFrame accent="gold" innerClassName="p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-mono-num text-xs font-semibold uppercase text-white">
                  Live Pixel Event Feed ({filteredEvents.length})
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter by event type"
                    value={eventFilter}
                    onChange={(e) => setEventFilter(e.target.value)}
                    className="font-mono-num rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    {eventTypes.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search IP, country, broker, session..."
                    className="rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 hover:border-sky-400/50"
                  >
                    <Download className="size-3.5" />
                    <span>CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearLogs}
                    className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-950/30 px-2.5 py-1.5 text-xs text-rose-300 hover:bg-rose-950/60"
                  >
                    <Trash2 className="size-3.5" />
                    <span>Clear</span>
                  </button>
                </div>
              </div>

              <div className="max-h-[460px] overflow-auto rounded border border-slate-800">
                <table className="w-full border-collapse text-left font-mono-num text-[11px]">
                  <thead className="sticky top-0 bg-slate-950 text-slate-400">
                    <tr>
                      <th className="border-b border-slate-800 px-3 py-2">Timestamp (UTC)</th>
                      <th className="border-b border-slate-800 px-3 py-2">Event</th>
                      <th className="border-b border-slate-800 px-3 py-2">IP &amp; Location</th>
                      <th className="border-b border-slate-800 px-3 py-2">Session</th>
                      <th className="border-b border-slate-800 px-3 py-2">Behavior / Metadata</th>
                      <th className="border-b border-slate-800 px-3 py-2">Referrer</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 bg-[#040814]">
                    {filteredEvents.map((ev) => (
                      <tr key={ev.id} className="hover:bg-slate-900/50">
                        <td className="whitespace-nowrap px-3 py-2 text-slate-400">{ev.timestamp.replace('T', ' ').slice(0, 19)}</td>
                        <td className="whitespace-nowrap px-3 py-2">
                          <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                            {ev.event}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-slate-200">
                          <div>{ev.ip}</div>
                          <div className="text-[10px] text-slate-500">{[ev.city, ev.region, ev.country].filter(Boolean).join(', ') || 'Edge'}</div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-slate-400">{ev.sessionId.slice(0, 18)}</td>
                        <td className="max-w-xs truncate px-3 py-2 text-slate-300" title={JSON.stringify(ev.metadata)}>
                          {Object.keys(ev.metadata || {}).length ? JSON.stringify(ev.metadata) : ev.path}
                        </td>
                        <td className="max-w-[140px] truncate px-3 py-2 text-slate-500">{ev.referrer || 'Direct'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SpatialFrame>
          </div>
        )}

        {/* ===================== TAB 2: TRACKED USERS DIRECTORY ===================== */}
        {tab === 'users' && (
          <SpatialFrame accent="cyan" innerClassName="p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="font-mono-num text-xs font-semibold uppercase text-sky-400">
                  Tracked Visitor &amp; Lead Sessions ({telemetry.users.length})
                </h2>
                <p className="text-xs text-slate-400">
                  Grouped by session ID with Cloudflare geo-IP, ISP/ASN, brokers clicked, and conversion actions.
                </p>
              </div>
              <Globe className="size-4 text-sky-400" aria-hidden="true" />
            </div>

            <div className="max-h-[540px] overflow-auto rounded border border-slate-800">
              <table className="w-full border-collapse text-left font-mono-num text-[11px]">
                <thead className="sticky top-0 bg-slate-950 text-slate-400">
                  <tr>
                    <th className="border-b border-slate-800 px-3 py-2">Visitor / Lead</th>
                    <th className="border-b border-slate-800 px-3 py-2">IP &amp; Geo / Network</th>
                    <th className="border-b border-slate-800 px-3 py-2">Activity</th>
                    <th className="border-b border-slate-800 px-3 py-2">Brokers Touched</th>
                    <th className="border-b border-slate-800 px-3 py-2">Journey Milestones</th>
                    <th className="border-b border-slate-800 px-3 py-2">Last Seen (UTC)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 bg-[#040814]">
                  {telemetry.users.map((u) => (
                    <tr key={u.sessionId} className="hover:bg-slate-900/50">
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-white">{u.fullName || u.sessionId.slice(0, 18)}</div>
                        <div className="text-[10px] text-amber-300">{u.email || 'Anonymous Visitor'}</div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-200">
                        <div>{u.ip}</div>
                        <div className="text-[10px] text-slate-400">
                          {[u.city, u.country].filter(Boolean).join(', ')} {u.org ? `· ${u.org}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-bold text-sky-300">{u.eventCount} events</td>
                      <td className="px-3 py-2.5 text-amber-300">
                        {u.brokersTouched.length ? u.brokersTouched.join(', ') : '—'}
                      </td>
                      <td className="max-w-xs px-3 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {u.events.slice(0, 6).map((evName) => (
                            <span key={evName} className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-300">
                              {evName}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-slate-400">
                        {u.lastSeen.replace('T', ' ').slice(0, 19)}
                      </td>
                    </tr>
                  ))}
                  {telemetry.users.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        No tracked users yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </SpatialFrame>
        )}

        {/* ===================== TAB 3: COPY SLOT MANAGER ===================== */}
        {tab === 'slots' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-white">Copy Slots &amp; Master Vault Manager</h2>
                <p className="text-xs text-slate-400">
                  Manage every paid $1,000 Copy Slot and $150,000 Master $1M TradeLocker account — edit balances, lot multipliers, splits, and live status.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddSlot((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
              >
                <Plus className="size-4" aria-hidden="true" />
                <span>Add Copy Slot Manually</span>
              </button>
            </div>

            {showAddSlot && (
              <SpatialFrame accent="gold" innerClassName="p-4">
                <form onSubmit={handleAddSlot} className="grid gap-3 sm:grid-cols-4">
                  <input
                    required
                    placeholder="Client Name"
                    value={newSlot.fullName}
                    onChange={(e) => setNewSlot({ ...newSlot, fullName: e.target.value })}
                    className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                  />
                  <input
                    placeholder="Client Email"
                    value={newSlot.email}
                    onChange={(e) => setNewSlot({ ...newSlot, email: e.target.value })}
                    className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                  />
                  <select
                    value={newSlot.plan}
                    onChange={(e) => setNewSlot({ ...newSlot, plan: e.target.value as 'copy_slot' | 'master' })}
                    className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="copy_slot">$1,000 Copy Slot</option>
                    <option value="master">$150K Master ($1M TL)</option>
                  </select>
                  <select
                    value={newSlot.platform}
                    onChange={(e) => {
                      const p = e.target.value as 'MT4' | 'MT5' | 'TRADELOCKER';
                      const br = p === 'MT4' ? 'Fyntura FX' : p === 'MT5' ? 'GatesFX' : 'HeroFX';
                      setNewSlot({ ...newSlot, platform: p, broker: br });
                    }}
                    className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="MT4">MT4 · Fyntura FX</option>
                    <option value="MT5">MT5 · GatesFX</option>
                    <option value="TRADELOCKER">TradeLocker · HeroFX</option>
                  </select>
                  <input
                    placeholder="Login / Email"
                    value={newSlot.login}
                    onChange={(e) => setNewSlot({ ...newSlot, login: e.target.value })}
                    className="font-mono-num rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                  />
                  <input
                    placeholder="Broker Server"
                    value={newSlot.server}
                    onChange={(e) => setNewSlot({ ...newSlot, server: e.target.value })}
                    className="font-mono-num rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                  />
                  <input
                    type="number"
                    placeholder="Balance USD"
                    value={newSlot.accountBalance}
                    onChange={(e) => setNewSlot({ ...newSlot, accountBalance: e.target.value })}
                    className="font-mono-num rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="rounded bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                  >
                    Create Slot
                  </button>
                </form>
              </SpatialFrame>
            )}

            <SpatialFrame accent="gold" innerClassName="p-4">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left font-mono-num text-[11px]">
                  <thead className="bg-slate-950 text-slate-400">
                    <tr>
                      <th className="border-b border-slate-800 px-3 py-2">Client &amp; Plan</th>
                      <th className="border-b border-slate-800 px-3 py-2">Platform / Broker / Login</th>
                      <th className="border-b border-slate-800 px-3 py-2">Balance (USD)</th>
                      <th className="border-b border-slate-800 px-3 py-2">Lot Mult</th>
                      <th className="border-b border-slate-800 px-3 py-2">Scaled L / 2L</th>
                      <th className="border-b border-slate-800 px-3 py-2">Split (User%)</th>
                      <th className="border-b border-slate-800 px-3 py-2">Status</th>
                      <th className="border-b border-slate-800 px-3 py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 bg-[#040814]">
                    {slots.map((slot) => (
                      <tr key={slot.id} className="hover:bg-slate-900/50">
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-white">{slot.fullName}</div>
                          <div className="text-[10px] text-slate-400">{slot.email || slot.sessionId}</div>
                          <span className={cn(
                            'mt-0.5 inline-block rounded px-1.5 py-0.5 text-[9px] font-bold uppercase',
                            slot.plan === 'master' ? 'bg-amber-400/20 text-amber-300' : 'bg-sky-500/15 text-sky-300'
                          )}>
                            {slot.plan === 'master' ? '$150K MASTER' : '$1K COPY SLOT'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-slate-200">
                          <div>{slot.platform || 'Pending'} · {slot.broker || '—'}</div>
                          <div className="text-[10px] text-slate-400">
                            {slot.login ? `${slot.login} @ ${slot.server}` : 'Awaiting credentials'}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            defaultValue={slot.accountBalance}
                            onBlur={(e) => {
                              const v = Number(e.target.value);
                              if (v > 0 && v !== slot.accountBalance) {
                                handleUpdateSlot(slot.id, { accountBalance: v });
                              }
                            }}
                            aria-label={`Account balance for ${slot.fullName}`}
                            className="w-24 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-amber-300"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            step="0.1"
                            min="0.1"
                            max="5"
                            defaultValue={slot.lotMultiplierOverride}
                            onBlur={(e) => {
                              const v = Number(e.target.value);
                              if (v > 0 && v !== slot.lotMultiplierOverride) {
                                handleUpdateSlot(slot.id, { lotMultiplierOverride: v });
                              }
                            }}
                            aria-label={`Lot multiplier for ${slot.fullName}`}
                            className="w-16 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-sky-300"
                          />
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-white">
                          {slot.baseLot.toFixed(2)} / {slot.flipLot.toFixed(2)}
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            aria-label={`User profit split for ${slot.fullName}`}
                            value={slot.userSplitPct}
                            onChange={(e) => handleUpdateSlot(slot.id, { userSplitPct: Number(e.target.value) })}
                            className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-emerald-400"
                          >
                            <option value={70}>70/30</option>
                            <option value={80}>80/20</option>
                            <option value={90}>90/10</option>
                            <option value={100}>100/0</option>
                          </select>
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            aria-label={`Status for ${slot.fullName}`}
                            value={slot.status}
                            onChange={(e) => handleUpdateSlot(slot.id, { status: e.target.value as CopySlotRecord['status'] })}
                            className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-semibold text-slate-100"
                          >
                            <option value="ACTIVE">ACTIVE</option>
                            <option value="PAUSED">PAUSED</option>
                            <option value="PENDING_CREDENTIALS">PENDING</option>
                            <option value="CLOSED_10PCT_LOSS">10% CLOSED</option>
                          </select>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateSlot(slot.id, {
                                  status: slot.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE',
                                })
                              }
                              aria-label={slot.status === 'ACTIVE' ? 'Pause slot' : 'Activate slot'}
                              className="rounded border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-amber-400 hover:text-amber-300"
                            >
                              {slot.status === 'ACTIVE' ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSlot(slot.id)}
                              aria-label="Delete slot"
                              className="rounded border border-rose-500/40 bg-rose-950/30 p-1.5 text-rose-300 hover:bg-rose-950/60"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {slots.length === 0 && (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                          No copy slots yet. Click “Add Copy Slot Manually” or complete a checkout on the public page.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </SpatialFrame>
          </div>
        )}

        {/* ===================== TAB 4: MASTER ACCOUNT & ALL SETTINGS ===================== */}
        {tab === 'master' && settings && (
          <form onSubmit={handleSaveSettings} className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-white">Master Account, Algorithm &amp; Platform Settings</h2>
                <p className="text-xs text-slate-400">
                  Every parameter below persists live to Cloudflare KV and updates the live API, lot scaler, broker links, and frontend immediately.
                </p>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-md bg-amber-400 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-300"
              >
                <Save className="size-4" aria-hidden="true" />
                <span>Save All Master Settings</span>
              </button>
            </div>

            {saveBanner && (
              <div className="flex items-center gap-2 rounded-md border border-emerald-500/40 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-300">
                <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
                <span>{saveBanner}</span>
              </div>
            )}

            <div className="grid gap-5 lg:grid-cols-2">
              {/* Group 1: Master Account Identity & Live Sizing */}
              <SpatialFrame accent="gold" innerClassName="p-5 space-y-3">
                <h3 className="font-mono-num text-xs font-semibold uppercase text-amber-300">
                  1. Master Account &amp; Global Copy Switch
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <SettingInput label="Algorithm Brand Name" value={settings.algorithmName} onChange={(v) => setSettings({ ...settings, algorithmName: v })} />
                  <SettingInput label="Trading Instrument" value={settings.instrument} onChange={(v) => setSettings({ ...settings, instrument: v })} />
                  <SettingNum label="Master Base Lot (L)" step="0.01" value={settings.masterBaseLot} onChange={(v) => setSettings({ ...settings, masterBaseLot: v })} />
                  <SettingNum label="Master Flip Lot (2L)" step="0.01" value={settings.masterFlipLot} onChange={(v) => setSettings({ ...settings, masterFlipLot: v })} />
                  <SettingNum label="Master Balance Display ($)" step="0.01" value={settings.masterBalanceDisplay} onChange={(v) => setSettings({ ...settings, masterBalanceDisplay: v })} />
                  <SettingNum label="Master Equity Display ($)" step="0.01" value={settings.masterEquityDisplay} onChange={(v) => setSettings({ ...settings, masterEquityDisplay: v })} />
                  <SettingNum label="EA Magic Number" step="1" value={settings.magicNumber} onChange={(v) => setSettings({ ...settings, magicNumber: v })} />
                  <SettingInput label="Target Leverage" value={settings.leverage} onChange={(v) => setSettings({ ...settings, leverage: v })} />
                </div>
                <label className="flex items-center gap-2 pt-2 text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={settings.copyTradingEnabled}
                    onChange={(e) => setSettings({ ...settings, copyTradingEnabled: e.target.checked })}
                    className="size-4 accent-amber-400"
                  />
                  <span>Master Copy-Trading Broadcast Enabled (Global Kill Switch)</span>
                </label>
              </SpatialFrame>

              {/* Group 2: PGT Gargantuan Algorithm Mechanics */}
              <SpatialFrame accent="cyan" innerClassName="p-5 space-y-3">
                <h3 className="font-mono-num text-xs font-semibold uppercase text-sky-400">
                  2. PGT Gargantuan EA Parameters (Exact Cloned Mechanics)
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <SettingInput label="Range Timeframe" value={settings.trailTimeframe} onChange={(v) => setSettings({ ...settings, trailTimeframe: v })} />
                  <SettingNum label="Lookback Bars (0..N-1)" step="1" value={settings.trailLookbackBars} onChange={(v) => setSettings({ ...settings, trailLookbackBars: v })} />
                  <SettingNum label="Trail Multiplier (0.20 = 20%)" step="0.01" value={settings.trailMultiplier} onChange={(v) => setSettings({ ...settings, trailMultiplier: v })} />
                  <SettingNum label="CloseBy Max Open Positions" step="1" value={settings.maxOpenPositionsBeforeCloseBy} onChange={(v) => setSettings({ ...settings, maxOpenPositionsBeforeCloseBy: v })} />
                  <SettingNum label="Min Trail Distance (pts)" step="1" value={settings.minTrailPoints} onChange={(v) => setSettings({ ...settings, minTrailPoints: v })} />
                  <SettingNum label="Trail Modify Step (pts)" step="1" value={settings.trailStepPoints} onChange={(v) => setSettings({ ...settings, trailStepPoints: v })} />
                  <SettingNum label="Session Start Hour (Server)" step="1" value={settings.sessionStartHour} onChange={(v) => setSettings({ ...settings, sessionStartHour: v })} />
                  <SettingNum label="EOD Flatten Hour (Zero Swap)" step="1" value={settings.sessionEndHour} onChange={(v) => setSettings({ ...settings, sessionEndHour: v })} />
                  <SettingNum label="Max Spread Filter (0 = Off)" step="1" value={settings.maxSpreadPoints} onChange={(v) => setSettings({ ...settings, maxSpreadPoints: v })} />
                </div>
              </SpatialFrame>

              {/* Group 3: Lot Scaling, Split Tiers & Master $150K Rules */}
              <SpatialFrame accent="gold" innerClassName="p-5 space-y-3">
                <h3 className="font-mono-num text-xs font-semibold uppercase text-amber-300">
                  3. Dynamic Lot Scaling, Splits &amp; Master Vault ($150K)
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <SettingNum label="Balance per 0.01 Lot ($)" step="1" value={settings.balancePer001Lot} onChange={(v) => setSettings({ ...settings, balancePer001Lot: v })} />
                  <SettingNum label="Global Subscriber Lot Mult" step="0.05" value={settings.globalLotMultiplier} onChange={(v) => setSettings({ ...settings, globalLotMultiplier: v })} />
                  <SettingNum label="Max Base Lot Cap (L)" step="1" value={settings.maxBaseLotCap} onChange={(v) => setSettings({ ...settings, maxBaseLotCap: v })} />
                  <SettingNum label="Copy Slot Access Price ($)" step="50" value={settings.copySlotPriceUsd} onChange={(v) => setSettings({ ...settings, copySlotPriceUsd: v })} />
                  <SettingNum label="Tier 1 ($1k-$10k) User %" step="1" value={settings.tier1SplitUser} onChange={(v) => setSettings({ ...settings, tier1SplitUser: v })} />
                  <SettingNum label="Tier 2 ($10k-$100k) User %" step="1" value={settings.tier2SplitUser} onChange={(v) => setSettings({ ...settings, tier2SplitUser: v })} />
                  <SettingNum label="Tier 3 ($100k-$1M) User %" step="1" value={settings.tier3SplitUser} onChange={(v) => setSettings({ ...settings, tier3SplitUser: v })} />
                  <SettingNum label="Master Clone Price ($)" step="1000" value={settings.masterPriceUsd} onChange={(v) => setSettings({ ...settings, masterPriceUsd: v })} />
                  <SettingNum label="Master Free Account ($)" step="10000" value={settings.masterFreeAccountSizeUsd} onChange={(v) => setSettings({ ...settings, masterFreeAccountSizeUsd: v })} />
                  <SettingNum label="Master Hard Loss Closure (%)" step="0.5" value={settings.masterMaxLossPct} onChange={(v) => setSettings({ ...settings, masterMaxLossPct: v })} />
                </div>
                <label className="flex items-center gap-2 pt-1 text-xs text-amber-200">
                  <input
                    type="checkbox"
                    checked={settings.masterAutoFlattenOnBreach}
                    onChange={(e) => setSettings({ ...settings, masterAutoFlattenOnBreach: e.target.checked })}
                    className="size-4 accent-amber-400"
                  />
                  <span>Auto-Flatten &amp; Close $1M Master TradeLocker Account at {settings.masterMaxLossPct}% Total Loss</span>
                </label>
              </SpatialFrame>

              {/* Group 4: Broker Links & API Bridge Endpoints */}
              <SpatialFrame accent="cyan" innerClassName="p-5 space-y-3">
                <h3 className="font-mono-num text-xs font-semibold uppercase text-sky-400">
                  4. Preferred Broker URLs &amp; API Keys / Bridges
                </h3>
                <div className="space-y-2.5">
                  <SettingInput label="MT4 — Fyntura FX Referral URL" value={settings.fynturaReferralUrl} onChange={(v) => setSettings({ ...settings, fynturaReferralUrl: v })} />
                  <SettingInput label="MT5 — GatesFX Referral URL" value={settings.gatesfxReferralUrl} onChange={(v) => setSettings({ ...settings, gatesfxReferralUrl: v })} />
                  <SettingInput label="TradeLocker — HeroFX Referral URL" value={settings.herofxReferralUrl} onChange={(v) => setSettings({ ...settings, herofxReferralUrl: v })} />
                  <div className="grid gap-3 pt-1 sm:grid-cols-2">
                    <SettingInput label="MetaApi Region" value={settings.metaApiRegion} onChange={(v) => setSettings({ ...settings, metaApiRegion: v })} />
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">TradeLocker Environment</label>
                      <select
                        value={settings.tradeLockerEnv}
                        onChange={(e) => setSettings({ ...settings, tradeLockerEnv: e.target.value as 'live' | 'demo' })}
                        className="font-mono-num w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="live">live.tradelocker.com</option>
                        <option value="demo">demo.tradelocker.com</option>
                      </select>
                    </div>
                    <SettingInput label="MetaApi Master Account ID" value={settings.metaApiMasterAccountId} onChange={(v) => setSettings({ ...settings, metaApiMasterAccountId: v })} />
                    <SettingInput label="CopyFactory Strategy ID" value={settings.metaApiCopyFactoryStrategyId} onChange={(v) => setSettings({ ...settings, metaApiCopyFactoryStrategyId: v })} />
                  </div>
                  <SettingInput label="QuantGPT MCP Endpoint" value={settings.quantGptMcpUrl} onChange={(v) => setSettings({ ...settings, quantGptMcpUrl: v })} />
                </div>

                {/* Server-Side API Key Vault (Saved securely in Cloudflare KV) */}
                <div className="mt-3 rounded border border-amber-400/35 bg-slate-950 p-3.5 font-mono-num text-[11px]">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-semibold uppercase text-amber-300">
                      Server-Side API Key Vault (Cloudflare Edge)
                    </span>
                    <span className="text-[10px] text-slate-400">Never exposed to browser</span>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[10px]">
                        <span className="text-slate-300">MetaApi.cloud Token</span>
                        <span className={secretsStatus.metaApiToken ? 'text-emerald-400' : 'text-amber-300'}>
                          {secretsStatus.metaApiToken ? `ACTIVE (${secretsPreview.metaApiToken || 'SET'})` : 'NOT SET'}
                        </span>
                      </div>
                      <input
                        type="password"
                        value={apiKeyInputs.metaApiToken}
                        onChange={(e) => setApiKeyInputs({ ...apiKeyInputs, metaApiToken: e.target.value })}
                        placeholder="Paste METAAPI_TOKEN..."
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between text-[10px]">
                        <span className="text-slate-300">TradeLocker Public API Key</span>
                        <span className={secretsStatus.tradeLockerApiKey ? 'text-emerald-400' : 'text-amber-300'}>
                          {secretsStatus.tradeLockerApiKey ? `ACTIVE (${secretsPreview.tradeLockerApiKey || 'SET'})` : 'NOT SET'}
                        </span>
                      </div>
                      <input
                        type="password"
                        value={apiKeyInputs.tradeLockerApiKey}
                        onChange={(e) => setApiKeyInputs({ ...apiKeyInputs, tradeLockerApiKey: e.target.value })}
                        placeholder="Paste TRADELOCKER_API_KEY..."
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between text-[10px]">
                        <span className="text-slate-300">QuantGPT API Key</span>
                        <span className={secretsStatus.quantGptApiKey ? 'text-emerald-400' : 'text-amber-300'}>
                          {secretsStatus.quantGptApiKey ? `ACTIVE (${secretsPreview.quantGptApiKey || 'SET'})` : 'NOT SET'}
                        </span>
                      </div>
                      <input
                        type="password"
                        value={apiKeyInputs.quantGptApiKey}
                        onChange={(e) => setApiKeyInputs({ ...apiKeyInputs, quantGptApiKey: e.target.value })}
                        placeholder="Paste QUANTGPT_API_KEY..."
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between text-[10px]">
                        <span className="text-slate-300">Stripe / Payment Secret</span>
                        <span className={secretsStatus.stripeSecretKey ? 'text-emerald-400' : 'text-slate-400'}>
                          {secretsStatus.stripeSecretKey ? `ACTIVE (${secretsPreview.stripeSecretKey || 'SET'})` : 'OPTIONAL'}
                        </span>
                      </div>
                      <input
                        type="password"
                        value={apiKeyInputs.stripeSecretKey}
                        onChange={(e) => setApiKeyInputs({ ...apiKeyInputs, stripeSecretKey: e.target.value })}
                        placeholder="Paste STRIPE_SECRET_KEY..."
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleSaveApiKeys}
                      className="inline-flex items-center gap-1.5 rounded bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                    >
                      <ShieldCheck className="size-3.5" aria-hidden="true" />
                      <span>Save API Keys to Server Vault</span>
                    </button>
                    {apiKeySavedMsg && <span className="text-[11px] text-emerald-300">{apiKeySavedMsg}</span>}
                  </div>
                </div>
              </SpatialFrame>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function SettingInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="mb-1 block text-[11px] text-slate-400">{label}</label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="font-mono-num w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
      />
    </div>
  );
}

function SettingNum({
  label,
  value,
  step,
  onChange,
}: {
  label: string;
  value: number;
  step: string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <label className="mb-1 block text-[11px] text-slate-400">{label}</label>
      <input
        type="number"
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="font-mono-num w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-amber-300 focus:border-amber-400 focus:outline-none"
      />
    </div>
  );
}
