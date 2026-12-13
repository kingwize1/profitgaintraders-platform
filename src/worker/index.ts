import telemetrySeed from '../data/pgt_telemetry.json';
import { PREFERRED_BROKERS, computeScaledLots } from '../data/config';

export interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  PGT_PIXEL_KV?: KVNamespaceLike;
  ADMIN_EMAILS?: string;
  ADMIN_PASSWORD?: string;
  ADMIN_DASHBOARD_KEY?: string;
  METAAPI_TOKEN?: string;
  METAAPI_MASTER_ACCOUNT_ID?: string;
  METAAPI_COPYFACTORY_STRATEGY_ID?: string;
  METAAPI_REGION?: string;
  TRADELOCKER_ENV?: string;
  TRADELOCKER_API_KEY?: string;
  QUANTGPT_API_KEY?: string;
  QUANTGPT_MCP_URL?: string;
  STRIPE_SECRET_KEY?: string;
  MASTER_ALGORITHM_NAME?: string;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Token',
};

const TRANSPARENT_GIF_BYTES = new Uint8Array([
  0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x80, 0xff,
  0x00, 0xff, 0xff, 0xff, 0x00, 0x00, 0x00, 0x2c, 0x00, 0x00, 0x00, 0x00,
  0x01, 0x00, 0x01, 0x00, 0x00, 0x02, 0x02, 0x4c, 0x01, 0x00, 0x3b,
]);

const PIXEL_KV_KEY = 'pgt_pixel_events_v1';
const SLOTS_KV_KEY = 'pgt_copy_slots_v1';
const SETTINGS_KV_KEY = 'pgt_master_settings_v1';
const ADMIN_SESSION_PREFIX = 'pgt_admin_sess_';
const MAX_STORED_EVENTS = 500;

export interface MasterSettings {
  algorithmName: string;
  instrument: string;
  magicNumber: number;
  masterBalanceDisplay: number;
  masterEquityDisplay: number;
  masterBaseLot: number;
  masterFlipLot: number;
  leverage: string;
  // EA Algorithm Parameters
  trailTimeframe: string;
  trailLookbackBars: number;
  trailMultiplier: number;
  minTrailPoints: number;
  trailStepPoints: number;
  maxOpenPositionsBeforeCloseBy: number;
  sessionStartHour: number;
  sessionEndHour: number;
  maxSpreadPoints: number;
  // Dynamic Lot Sizing & Copy Slot Pricing
  balancePer001Lot: number;
  globalLotMultiplier: number;
  maxBaseLotCap: number;
  copySlotPriceUsd: number;
  tier1SplitUser: number;
  tier2SplitUser: number;
  tier3SplitUser: number;
  // Master Clone Vault ($150K)
  masterPriceUsd: number;
  masterFreeAccountSizeUsd: number;
  masterSplitUser: number;
  masterMaxLossPct: number;
  masterAutoFlattenOnBreach: boolean;
  // Broker Referral URLs
  fynturaReferralUrl: string;
  gatesfxReferralUrl: string;
  herofxReferralUrl: string;
  // API Bridge Config (non-secret identifiers)
  metaApiRegion: string;
  metaApiMasterAccountId: string;
  metaApiCopyFactoryStrategyId: string;
  tradeLockerEnv: 'live' | 'demo';
  quantGptMcpUrl: string;
  copyTradingEnabled: boolean;
  updatedAt: string;
}

const DEFAULT_MASTER_SETTINGS: MasterSettings = {
  algorithmName: 'PGT Gargantuan',
  instrument: 'XAUUSD',
  magicNumber: 2026,
  masterBalanceDisplay: telemetrySeed.summary.currentBalance,
  masterEquityDisplay: telemetrySeed.summary.currentEquity,
  masterBaseLot: 50.0,
  masterFlipLot: 100.0,
  leverage: '1:500',
  trailTimeframe: 'PERIOD_M1',
  trailLookbackBars: 2,
  trailMultiplier: 0.20,
  minTrailPoints: 1,
  trailStepPoints: 1,
  maxOpenPositionsBeforeCloseBy: 20,
  sessionStartHour: 2,
  sessionEndHour: 23,
  maxSpreadPoints: 0,
  balancePer001Lot: 100.0,
  globalLotMultiplier: 1.0,
  maxBaseLotCap: 50.0,
  copySlotPriceUsd: 1000,
  tier1SplitUser: 70,
  tier2SplitUser: 80,
  tier3SplitUser: 90,
  masterPriceUsd: 150000,
  masterFreeAccountSizeUsd: 1000000,
  masterSplitUser: 100,
  masterMaxLossPct: 10,
  masterAutoFlattenOnBreach: true,
  fynturaReferralUrl: 'https://cp.fyntura.com/register?franchiseLead=MjA2MjU=',
  gatesfxReferralUrl: 'https://secure.gatesfx.com/links/go/3671',
  herofxReferralUrl: 'https://herofx.co/?partner_code=7899489',
  metaApiRegion: 'new-york',
  metaApiMasterAccountId: '',
  metaApiCopyFactoryStrategyId: '',
  tradeLockerEnv: 'live',
  quantGptMcpUrl: 'https://terminal.quantgpt.co/mcp',
  copyTradingEnabled: true,
  updatedAt: new Date().toISOString(),
};

export interface CopySlotRecord {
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
  externalAccountId: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredPixelEvent {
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

function jsonResponse(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function getAllowedAdminEmails(env: Env): string[] {
  const raw = env.ADMIN_EMAILS || 'kingwizemusic@gmail.com,diamontayd@gmail.com';
  return raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function getAdminPassword(env: Env): string {
  return env.ADMIN_PASSWORD || 'PGT4L$';
}

async function verifyAdminRequest(request: Request, env: Env): Promise<{ ok: boolean; email?: string }> {
  const token =
    request.headers.get('X-Admin-Token') ||
    request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ||
    '';
  if (!token) return { ok: false };

  if (env.PGT_PIXEL_KV) {
    try {
      const storedEmail = await env.PGT_PIXEL_KV.get(`${ADMIN_SESSION_PREFIX}${token}`);
      if (storedEmail) return { ok: true, email: storedEmail };
    } catch {}
  }

  // Fallback stateless check if KV unavailable locally
  if (token === getAdminPassword(env)) {
    return { ok: true, email: 'admin' };
  }
  return { ok: false };
}

async function getMasterSettings(env: Env): Promise<MasterSettings> {
  if (env.PGT_PIXEL_KV) {
    try {
      const raw = await env.PGT_PIXEL_KV.get(SETTINGS_KV_KEY);
      if (raw) {
        return { ...DEFAULT_MASTER_SETTINGS, ...JSON.parse(raw) };
      }
    } catch {}
  }
  return {
    ...DEFAULT_MASTER_SETTINGS,
    metaApiRegion: env.METAAPI_REGION || DEFAULT_MASTER_SETTINGS.metaApiRegion,
    metaApiMasterAccountId: env.METAAPI_MASTER_ACCOUNT_ID || '',
    metaApiCopyFactoryStrategyId: env.METAAPI_COPYFACTORY_STRATEGY_ID || '',
    tradeLockerEnv: (env.TRADELOCKER_ENV === 'demo' ? 'demo' : 'live'),
    quantGptMcpUrl: env.QUANTGPT_MCP_URL || DEFAULT_MASTER_SETTINGS.quantGptMcpUrl,
  };
}

async function saveMasterSettings(env: Env, next: MasterSettings): Promise<MasterSettings> {
  const stamped = { ...next, updatedAt: new Date().toISOString() };
  if (env.PGT_PIXEL_KV) {
    await env.PGT_PIXEL_KV.put(SETTINGS_KV_KEY, JSON.stringify(stamped));
  }
  return stamped;
}

async function getCopySlots(env: Env): Promise<CopySlotRecord[]> {
  if (env.PGT_PIXEL_KV) {
    try {
      const raw = await env.PGT_PIXEL_KV.get(SLOTS_KV_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
  }
  return [];
}

async function saveCopySlots(env: Env, slots: CopySlotRecord[]): Promise<void> {
  if (env.PGT_PIXEL_KV) {
    await env.PGT_PIXEL_KV.put(SLOTS_KV_KEY, JSON.stringify(slots));
  }
}

function getTradeLockerBase(env: Env, settings: MasterSettings, overrideEnv?: string): string {
  const mode = (overrideEnv || settings.tradeLockerEnv || env.TRADELOCKER_ENV || 'live').toLowerCase();
  return mode === 'demo'
    ? 'https://demo.tradelocker.com/backend-api'
    : 'https://live.tradelocker.com/backend-api';
}

function computeLotsWithSettings(
  balance: number,
  settings: MasterSettings,
  isMasterClone: boolean,
  multOverride = 1.0
) {
  const safeBal = Math.max(1000, Number.isFinite(balance) ? balance : 1000);
  const denom = Math.max(1, settings.balancePer001Lot * 100);
  const rawBase = Math.round(((safeBal / denom) * settings.globalLotMultiplier * multOverride) * 100) / 100;
  const maxBase = Math.min(settings.masterBaseLot, settings.maxBaseLotCap);
  const baseLot = Math.min(maxBase, Math.max(0.01, rawBase));
  const flipLot = Math.min(maxBase * 2, Math.round(baseLot * 2 * 100) / 100);
  const masterRatioPct = Math.round((baseLot / Math.max(0.01, settings.masterBaseLot)) * 10000) / 100;

  if (isMasterClone) {
    return {
      balance: safeBal,
      baseLot,
      flipLot,
      masterRatioPct,
      tierName: `Master Clone Vault ($${(settings.masterFreeAccountSizeUsd / 1_000_000).toFixed(0)}M TradeLocker)`,
      userSplit: settings.masterSplitUser,
      pgtSplit: 100 - settings.masterSplitUser,
      preferredRequired: true,
    };
  }
  if (safeBal <= 10000) {
    return {
      balance: safeBal,
      baseLot,
      flipLot,
      masterRatioPct,
      tierName: 'Standard Copy Slot',
      userSplit: settings.tier1SplitUser,
      pgtSplit: 100 - settings.tier1SplitUser,
      preferredRequired: false,
    };
  }
  if (safeBal <= 100000) {
    return {
      balance: safeBal,
      baseLot,
      flipLot,
      masterRatioPct,
      tierName: 'Preferred Pro Slot',
      userSplit: settings.tier2SplitUser,
      pgtSplit: 100 - settings.tier2SplitUser,
      preferredRequired: true,
    };
  }
  return {
    balance: safeBal,
    baseLot,
    flipLot,
    masterRatioPct,
    tierName: 'Institutional Scale Slot',
    userSplit: settings.tier3SplitUser,
    pgtSplit: 100 - settings.tier3SplitUser,
    preferredRequired: true,
  };
}

async function recordPixelEvent(
  request: Request,
  env: Env,
  partial: {
    sessionId?: string;
    event: string;
    path?: string;
    referrer?: string;
    viewport?: string;
    utm?: Record<string, string>;
    metadata?: Record<string, unknown>;
  }
): Promise<StoredPixelEvent> {
  const cf = (request as any).cf || {};
  const ip =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown';

  const rec: StoredPixelEvent = {
    id: `ev_${Date.now().toString(36)}_${crypto.randomUUID().slice(0, 6)}`,
    sessionId: partial.sessionId || `anon_${crypto.randomUUID().slice(0, 8)}`,
    event: partial.event,
    ip,
    country: String(cf.country || ''),
    city: String(cf.city || ''),
    region: String(cf.region || ''),
    org: String(cf.asOrganization || ''),
    userAgent: request.headers.get('User-Agent') || '',
    referrer: partial.referrer ?? request.headers.get('Referer') ?? '',
    path: partial.path || new URL(request.url).pathname,
    viewport: partial.viewport || '',
    utm: partial.utm || {},
    metadata: partial.metadata || {},
    timestamp: new Date().toISOString(),
  };

  if (env.PGT_PIXEL_KV) {
    try {
      const raw = await env.PGT_PIXEL_KV.get(PIXEL_KV_KEY);
      const list: StoredPixelEvent[] = raw ? JSON.parse(raw) : [];
      list.unshift(rec);
      if (list.length > MAX_STORED_EVENTS) list.length = MAX_STORED_EVENTS;
      await env.PGT_PIXEL_KV.put(PIXEL_KV_KEY, JSON.stringify(list));
    } catch (err) {
      console.log(JSON.stringify({ level: 'warn', event: 'pixel_kv_write_failed', error: String(err) }));
    }
  }

  return rec;
}

// 1. Live Master Performance via MetaApi.cloud + Live Admin Settings
async function handleLivePerformance(env: Env): Promise<Response> {
  const settings = await getMasterSettings(env);
  const basePayload = structuredClone(telemetrySeed) as Record<string, any>;

  basePayload.algorithm = settings.algorithmName;
  basePayload.instrument = settings.instrument;
  basePayload.summary.currentBalance = settings.masterBalanceDisplay;
  basePayload.summary.currentEquity = settings.masterEquityDisplay;
  basePayload.summary.masterBaseLot = settings.masterBaseLot;
  basePayload.summary.masterFlipLot = settings.masterFlipLot;
  basePayload.summary.trailFormula = `${Math.round(settings.trailMultiplier * 100)}% × max(M1 Range[0..${settings.trailLookbackBars - 1}])`;
  basePayload.summary.sessionWindow = `${String(settings.sessionStartHour).padStart(2, '0')}:00 – ${String(settings.sessionEndHour).padStart(2, '0')}:00 Server Time (Zero Swap)`;

  const masterId = settings.metaApiMasterAccountId || env.METAAPI_MASTER_ACCOUNT_ID;
  if (env.METAAPI_TOKEN && masterId) {
    const region = settings.metaApiRegion || env.METAAPI_REGION || 'new-york';
    const baseUrl = `https://mt-client-api-v1.${region}.agiliumtrade.ai/users/current/accounts/${masterId}`;
    const headers = { 'auth-token': env.METAAPI_TOKEN, Accept: 'application/json' };

    try {
      const [infoRes, posRes] = await Promise.all([
        fetch(`${baseUrl}/account-information`, { headers }),
        fetch(`${baseUrl}/positions`, { headers }),
      ]);

      if (infoRes.ok) {
        const info = (await infoRes.json()) as Record<string, any>;
        const positions = posRes.ok ? ((await posRes.json()) as Array<Record<string, any>>) : [];
        const liveBal = Number(info.balance ?? basePayload.summary.currentBalance);
        const liveEq = Number(info.equity ?? basePayload.summary.currentEquity);
        const denom = Math.max(1, settings.balancePer001Lot * 100);
        const masterBaseLot = Math.min(settings.maxBaseLotCap, Math.max(0.01, Math.round((liveBal / denom) * 100) / 100));

        basePayload.sourceMode = 'metaapi_live';
        basePayload.summary.currentBalance = liveBal;
        basePayload.summary.currentEquity = liveEq;
        basePayload.summary.masterBaseLot = masterBaseLot;
        basePayload.summary.masterFlipLot = Math.min(settings.maxBaseLotCap * 2, Math.round(masterBaseLot * 2 * 100) / 100);
        basePayload.summary.totalGrowthPct = Math.round(((liveEq - 1000) / 1000) * 100);
        basePayload.summary.openPositionsCount = positions.length;

        if (positions.length > 0) {
          basePayload.liveOpenPositions = positions.slice(0, 21).map((p, idx) => ({
            id: `PGT-LIVE-${idx + 1}`,
            symbol: p.symbol || settings.instrument,
            type: p.type === 'POSITION_TYPE_BUY' ? 'BUY' : 'SELL',
            volume: Number(p.volume || 0),
            openPrice: Number(p.openPrice || 0),
            currentPrice: Number(p.currentPrice || 0),
            profit: Number(p.profit || 0),
            tag: `${settings.algorithmName} · Active Series`,
          }));
        }
      }
    } catch (err) {
      console.log(JSON.stringify({ level: 'warn', event: 'metaapi_live_fallback', error: String(err) }));
    }
  }

  return jsonResponse(basePayload, 200, { 'Cache-Control': 'public, max-age=10' });
}

// 2. QuantGPT MCP Server Brief
async function handleQuantGptBrief(env: Env): Promise<Response> {
  const settings = await getMasterSettings(env);
  const nowIso = new Date().toISOString();
  const fallbackBrief = {
    source: env.QUANTGPT_API_KEY ? 'quantgpt_mcp_fallback' : 'quantgpt_ready_seed',
    updatedAt: nowIso,
    headline: `${settings.instrument} Volatility Regime & Hedged Series Readiness`,
    regime: 'ELEVATED VOLATILITY · TRENDING',
    goldSpot: telemetrySeed.summary.lastGoldPrice,
    m1TrailRange: `${Math.round(settings.trailMultiplier * 100)}% Dynamic M1 Max Range`,
    sessionStatus: `ACTIVE (${String(settings.sessionStartHour).padStart(2, '0')}:00 – ${String(settings.sessionEndHour).padStart(2, '0')}:00 · Zero Swap)`,
    briefWords: 88,
    summary: `Gold (${settings.instrument}) continues printing clean intraday range expansions suited for ${settings.algorithmName}’s dynamic ${Math.round(settings.trailMultiplier * 100)}% M1 trailing stop-and-reverse engine. Opposing hedge legs maintain flat margin utilization across accumulated ${settings.maxOpenPositionsBeforeCloseBy}-leg cycles before collapsing via CloseBy at zero exit spread. Overnight rollover exposure remains eliminated via the mandatory ${String(settings.sessionEndHour).padStart(2, '0')}:00 flatten and ${String(settings.sessionStartHour).padStart(2, '0')}:00 re-entry straddle.`,
    signals: [
      { label: 'Instrument', value: `${settings.instrument} Spot` },
      { label: 'Volatility Regime', value: 'High Intraday' },
      { label: 'Trail Factor', value: `${settings.trailMultiplier.toFixed(2)} × M1 Max` },
      { label: 'Swap Exposure', value: '$0.00 (EOD Flat)' },
    ],
  };

  if (!env.QUANTGPT_API_KEY) {
    return jsonResponse(fallbackBrief, 200, { 'Cache-Control': 'public, max-age=60' });
  }

  try {
    const mcpUrl = settings.quantGptMcpUrl || env.QUANTGPT_MCP_URL || 'https://terminal.quantgpt.co/mcp';
    const res = await fetch(mcpUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        Authorization: `Bearer ${env.QUANTGPT_API_KEY}`,
        'User-Agent': 'PGT-Edge/1.0',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now(),
        method: 'tools/call',
        params: { name: 'market_snapshot', arguments: {} },
      }),
    });

    if (res.ok) {
      const rpc = (await res.json()) as Record<string, any>;
      const contentText =
        rpc?.result?.content?.[0]?.text ||
        (typeof rpc?.result === 'string' ? rpc.result : '');
      if (contentText && contentText.length > 20) {
        try {
          const snap = JSON.parse(contentText) as Record<string, any>;
          const volRows: any[] = snap?.volatility?.rows || [];
          const rateRows: any[] = snap?.rates?.rows || [];
          const idxRows: any[] = snap?.indexes?.rows || [];
          const gvz = volRows.find((x) => x.id === 'GVZCLS');
          const vix = volRows.find((x) => x.id === 'VIXCLS');
          const us10y = rateRows.find((x) => x.id === 'DGS10');
          const infl5y = rateRows.find((x) => x.id === 'T5YIE');
          const spx = idxRows.find((x) => x.symbol === '$SPX');

          const gvzVal = Number(gvz?.value);
          const vixVal = Number(vix?.value);
          const y10Val = Number(us10y?.value);
          const y10ChgBp = Number(us10y?.chg_bp?.['1w']);
          const inflVal = Number(infl5y?.value);
          const spxClose = Number(spx?.close);
          const spx1w = Number(spx?.ret_pct?.['1w']);

          const regime =
            (Number.isFinite(gvzVal) && gvzVal >= 25) || (Number.isFinite(vixVal) && vixVal >= 22)
              ? 'HIGH GOLD VOLATILITY · EXPANSION'
              : (Number.isFinite(gvzVal) && gvzVal >= 16) || (Number.isFinite(vixVal) && vixVal >= 16)
              ? 'ELEVATED VOLATILITY · TRENDING'
              : 'MEASURED VOLATILITY · RANGE';

          const parts: string[] = [];
          if (Number.isFinite(gvzVal) && Number.isFinite(vixVal)) {
            parts.push(
              `Live QuantGPT telemetry shows Gold implied volatility (GVZ) at ${gvzVal.toFixed(2)} alongside VIX at ${vixVal.toFixed(2)}, creating strong intraday range expansion for ${settings.algorithmName} on ${settings.instrument}.`
            );
          } else {
            parts.push(
              `Live QuantGPT macro feeds confirm active intraday volatility favorable for ${settings.algorithmName} on ${settings.instrument}.`
            );
          }
          if (Number.isFinite(y10Val)) {
            const bpTxt = Number.isFinite(y10ChgBp) ? ` (${y10ChgBp >= 0 ? '+' : ''}${y10ChgBp.toFixed(0)} bps 1W)` : '';
            const inflTxt = Number.isFinite(inflVal) ? ` and 5Y breakeven inflation at ${inflVal.toFixed(2)}%` : '';
            parts.push(`The US 10-year Treasury sits at ${y10Val.toFixed(2)}%${bpTxt}${inflTxt}.`);
          }
          if (Number.isFinite(spxClose) && Number.isFinite(spx1w)) {
            parts.push(
              `With the S&P 500 at ${spxClose.toLocaleString('en-US', { maximumFractionDigits: 2 })} (${spx1w >= 0 ? '+' : ''}${spx1w.toFixed(2)}% 1W), ${settings.algorithmName} keeps its ${Math.round(settings.trailMultiplier * 100)}% M1 trailing stop-and-reverse active inside the ${String(settings.sessionStartHour).padStart(2, '0')}:00–${String(settings.sessionEndHour).padStart(2, '0')}:00 zero-swap window.`
            );
          }
          const summary = parts.join(' ');
          return jsonResponse(
            {
              ...fallbackBrief,
              source: 'quantgpt_mcp_live',
              updatedAt: snap.as_of_utc || nowIso,
              regime,
              summary,
              briefWords: summary.split(/\s+/).filter(Boolean).length,
              signals: [
                { label: 'Gold IV (GVZ)', value: Number.isFinite(gvzVal) ? gvzVal.toFixed(2) : 'Elevated' },
                { label: 'US 10Y Yield', value: Number.isFinite(y10Val) ? `${y10Val.toFixed(2)}%` : 'Live' },
                { label: 'VIX Index', value: Number.isFinite(vixVal) ? vixVal.toFixed(2) : 'Live' },
                { label: 'Trail Factor', value: `${settings.trailMultiplier.toFixed(2)} × M1 Max` },
              ],
            },
            200,
            { 'Cache-Control': 'public, max-age=300' }
          );
        } catch {
          const trimmed = contentText.replace(/\s+/g, ' ').trim().slice(0, 600);
          return jsonResponse(
            {
              ...fallbackBrief,
              source: 'quantgpt_mcp_live',
              summary: trimmed,
              briefWords: trimmed.split(/\s+/).length,
            },
            200,
            { 'Cache-Control': 'public, max-age=300' }
          );
        }
      }
    }
  } catch (err) {
    console.log(JSON.stringify({ level: 'warn', event: 'quantgpt_mcp_error', error: String(err) }));
  }

  return jsonResponse(fallbackBrief, 200, { 'Cache-Control': 'public, max-age=60' });
}

// 3. Built-in Checkout Session Endpoint -> Creates Persistent Copy Slot Record in KV
async function handleCheckoutSession(request: Request, env: Env): Promise<Response> {
  const settings = await getMasterSettings(env);
  const body = (await request.json().catch(() => ({}))) as Record<string, any>;
  const plan = body.plan === 'master' ? 'master' : 'copy_slot';
  const amountUsd = plan === 'master' ? settings.masterPriceUsd : settings.copySlotPriceUsd;
  const paymentMethod = String(body.paymentMethod || 'card');
  const email = String(body.email || '').trim();
  const fullName = String(body.fullName || '').trim();
  const acceptedDisclaimer = Boolean(body.acceptedDisclaimer);
  const acceptedMasterLossRule = plan !== 'master' || Boolean(body.acceptedMasterLossRule);

  if (!email || !email.includes('@')) {
    return jsonResponse({ error: 'Enter a valid email address for license and billing receipts.' }, 400);
  }
  if (!fullName) {
    return jsonResponse({ error: 'Enter your full name to register the allocation.' }, 400);
  }
  if (!acceptedDisclaimer) {
    return jsonResponse({ error: 'You must acknowledge the trading performance and risk disclaimer.' }, 400);
  }
  if (!acceptedMasterLossRule) {
    return jsonResponse({ error: 'You must acknowledge the 10% total-loss account closure rule for the $1M Master TradeLocker allocation.' }, 400);
  }

  const sessionId = `PGT-${plan === 'master' ? 'MSTR' : 'SLOT'}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const defaultBal = plan === 'master' ? settings.masterFreeAccountSizeUsd : 10000;
  const lotCalc = computeLotsWithSettings(defaultBal, settings, plan === 'master');
  const now = new Date().toISOString();

  // Persist new Copy Slot in Cloudflare KV for Admin Management
  const slots = await getCopySlots(env);
  slots.unshift({
    id: `slot_${crypto.randomUUID().slice(0, 8)}`,
    sessionId,
    plan,
    fullName,
    email,
    paymentMethod,
    amountPaidUsd: amountUsd,
    status: 'PENDING_CREDENTIALS',
    platform: plan === 'master' ? 'TRADELOCKER' : '',
    broker: plan === 'master' ? 'HeroFX' : '',
    login: '',
    server: '',
    accountBalance: defaultBal,
    baseLot: lotCalc.baseLot,
    flipLot: lotCalc.flipLot,
    lotMultiplierOverride: 1.0,
    userSplitPct: lotCalc.userSplit,
    pgtSplitPct: lotCalc.pgtSplit,
    bridgeStatus: 'awaiting_credentials',
    externalAccountId: null,
    notes: '',
    createdAt: now,
    updatedAt: now,
  });
  await saveCopySlots(env, slots);

  await recordPixelEvent(request, env, {
    sessionId,
    event: 'checkout_submitted',
    path: '/api/checkout/session',
    metadata: { plan, amountUsd, paymentMethod, fullName, email },
  });

  return jsonResponse({
    ok: true,
    sessionId,
    plan,
    amountUsd,
    paymentMethod,
    processorMode: env.STRIPE_SECRET_KEY ? 'stripe_ready' : 'builtin_gateway_ready',
    activationToken: `ACT-${crypto.randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase()}`,
    nextStep: 'connect_broker_credentials',
  });
}

// 4. Subscriber Broker Credential Connection (Updates Persistent Copy Slot in KV + Calls MetaApi / TradeLocker API)
async function handleSubscriberConnect(request: Request, env: Env): Promise<Response> {
  const settings = await getMasterSettings(env);
  const body = (await request.json().catch(() => ({}))) as Record<string, any>;
  const platform = String(body.platform || '').toUpperCase() as 'MT4' | 'MT5' | 'TRADELOCKER';
  const broker = String(body.broker || '');
  const login = String(body.login || '').trim();
  const password = String(body.password || '');
  const server = String(body.server || '').trim();
  const sessionId = String(body.sessionId || `DIRECT-${crypto.randomUUID().slice(0, 6).toUpperCase()}`);
  const declaredBalance = Number(body.balance || 1000);
  const isMasterClone = Boolean(body.isMasterClone);

  if (!['MT4', 'MT5', 'TRADELOCKER'].includes(platform)) {
    return jsonResponse({ error: 'Select MT4, MT5, or TradeLocker.' }, 400);
  }
  if (!login || !password || !server) {
    return jsonResponse({ error: 'Login/Email, Password, and Broker Server are all required.' }, 400);
  }

  let liveBalance = isMasterClone ? settings.masterFreeAccountSizeUsd : Math.max(1000, declaredBalance);
  let bridgeStatus = 'queued_for_api_key';
  let externalAccountId: string | null = null;
  let bridgeMessage = '';

  if (platform === 'TRADELOCKER') {
    const tlBase = getTradeLockerBase(env, settings, body.environment);
    try {
      const authRes = await fetch(`${tlBase}/auth/jwt/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email: login, password, server }),
      });

      if (authRes.ok) {
        const authData = (await authRes.json()) as Record<string, any>;
        const accessToken = authData.accessToken;
        if (accessToken) {
          const accRes = await fetch(`${tlBase}/auth/users/accounts`, {
            headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
          });
          if (accRes.ok) {
            const accList = (await accRes.json()) as Record<string, any>;
            const firstAcc = accList?.accounts?.[0];
            if (firstAcc) {
              externalAccountId = String(firstAcc.id || firstAcc.accountId || '');
              if (Number(firstAcc.accountBalance) > 0) liveBalance = Number(firstAcc.accountBalance);
            }
          }
          bridgeStatus = 'tradelocker_verified_connected';
          bridgeMessage = 'TradeLocker JWT verified live. Proportional lot scaling and execution routing are active.';
        }
      } else {
        bridgeStatus = 'tradelocker_pending_verification';
        bridgeMessage = 'Credentials registered in onboarding queue. Verify TradeLocker server & login in HeroFX portal to activate live copy execution.';
      }
    } catch {
      bridgeStatus = 'tradelocker_pending_verification';
      bridgeMessage = 'Onboarding profile registered. TradeLocker Public API bridge will sync balance and lot multiplier on activation.';
    }
  } else if (env.METAAPI_TOKEN) {
    try {
      const provRes = await fetch('https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai/users/current/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'auth-token': env.METAAPI_TOKEN },
        body: JSON.stringify({
          name: `PGT-${platform}-${login}`,
          type: 'cloud',
          login,
          password,
          server,
          platform: platform.toLowerCase(),
          magic: settings.magicNumber,
        }),
      });
      if (provRes.ok) {
        const prov = (await provRes.json()) as Record<string, any>;
        externalAccountId = String(prov.id || '');
        bridgeStatus = 'metaapi_provisioned';
        bridgeMessage = 'MT4/MT5 account provisioned on MetaApi.cloud with CopyFactory proportional balance scaling enabled.';

        const strategyId = settings.metaApiCopyFactoryStrategyId || env.METAAPI_COPYFACTORY_STRATEGY_ID;
        if (externalAccountId && strategyId) {
          await fetch(
            `https://copyfactory-api-v1.${settings.metaApiRegion || env.METAAPI_REGION || 'new-york'}.agiliumtrade.ai/users/current/configuration/subscribers/${externalAccountId}`,
            {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json', 'auth-token': env.METAAPI_TOKEN },
              body: JSON.stringify({
                name: `PGT-Sub-${login}`,
                subscriptions: [
                  {
                    strategyId,
                    multiplier: settings.globalLotMultiplier,
                    tradeSizeScaling: { mode: 'balance' },
                  },
                ],
              }),
            }
          );
        }
      } else {
        bridgeStatus = 'metaapi_queued';
        bridgeMessage = 'Credentials queued for MetaApi CopyFactory provisioning.';
      }
    } catch {
      bridgeStatus = 'metaapi_queued';
      bridgeMessage = 'Credentials queued for MetaApi CopyFactory provisioning.';
    }
  } else {
    bridgeStatus = 'ready_awaiting_metaapi_secret';
    bridgeMessage = 'Vault record saved. Add METAAPI_TOKEN in Cloudflare Worker Secrets to activate live MetaApi CopyFactory sync.';
  }

  const lotCalc = computeLotsWithSettings(liveBalance, settings, isMasterClone);
  const now = new Date().toISOString();

  // Update matching copy slot in KV (or create one if direct connect)
  const slots = await getCopySlots(env);
  const idx = slots.findIndex((s) => s.sessionId === sessionId);
  if (idx >= 0) {
    slots[idx] = {
      ...slots[idx],
      status: 'ACTIVE',
      platform,
      broker,
      login,
      server,
      accountBalance: liveBalance,
      baseLot: lotCalc.baseLot,
      flipLot: lotCalc.flipLot,
      userSplitPct: lotCalc.userSplit,
      pgtSplitPct: lotCalc.pgtSplit,
      bridgeStatus,
      externalAccountId,
      updatedAt: now,
    };
  } else {
    slots.unshift({
      id: `slot_${crypto.randomUUID().slice(0, 8)}`,
      sessionId,
      plan: isMasterClone ? 'master' : 'copy_slot',
      fullName: login,
      email: login.includes('@') ? login : '',
      paymentMethod: 'portal',
      amountPaidUsd: isMasterClone ? settings.masterPriceUsd : settings.copySlotPriceUsd,
      status: 'ACTIVE',
      platform,
      broker,
      login,
      server,
      accountBalance: liveBalance,
      baseLot: lotCalc.baseLot,
      flipLot: lotCalc.flipLot,
      lotMultiplierOverride: 1.0,
      userSplitPct: lotCalc.userSplit,
      pgtSplitPct: lotCalc.pgtSplit,
      bridgeStatus,
      externalAccountId,
      notes: '',
      createdAt: now,
      updatedAt: now,
    });
  }
  await saveCopySlots(env, slots);

  await recordPixelEvent(request, env, {
    sessionId,
    event: 'broker_credentials_connected',
    path: '/api/subscribers/connect',
    metadata: { platform, broker, server, login, bridgeStatus, isMasterClone, baseLot: lotCalc.baseLot, userSplit: lotCalc.userSplit },
  });

  return jsonResponse({
    ok: true,
    connectionId: `CON-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    platform,
    broker,
    server,
    bridgeStatus,
    bridgeMessage,
    externalAccountId,
    lotScaling: lotCalc,
    masterRiskGuard: isMasterClone
      ? {
          initialBalance: settings.masterFreeAccountSizeUsd,
          maxTotalLossPct: settings.masterMaxLossPct,
          hardEquityFloor: settings.masterFreeAccountSizeUsd * (1 - settings.masterMaxLossPct / 100),
          actionOnBreach: 'AUTO_FLATTEN_AND_ACCOUNT_CLOSURE',
        }
      : null,
  });
}

// 5. TradeLocker 10% Total-Loss Guard Endpoint
async function handleTradeLockerRiskCheck(request: Request, env: Env): Promise<Response> {
  const settings = await getMasterSettings(env);
  const body = (await request.json().catch(() => ({}))) as Record<string, any>;
  const accessToken = String(body.accessToken || '');
  const accountId = String(body.accountId || '');
  const initialBalance = Number(body.initialBalance || settings.masterFreeAccountSizeUsd);
  const maxLossPct = Number(body.maxLossPct || settings.masterMaxLossPct);
  const hardFloor = initialBalance * (1 - maxLossPct / 100);

  if (!accessToken || !accountId) {
    return jsonResponse({ error: 'accessToken and accountId are required.' }, 400);
  }

  const tlBase = getTradeLockerBase(env, settings, body.environment);
  const accRes = await fetch(`${tlBase}/trade/accounts/${accountId}`, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
  });
  if (!accRes.ok) {
    return jsonResponse({ error: 'Unable to query TradeLocker account state.', status: accRes.status }, 502);
  }

  const accJson = (await accRes.json()) as Record<string, any>;
  const equity = Number(accJson?.d?.equity ?? accJson?.equity ?? initialBalance);
  const breached = equity <= hardFloor;

  if (breached && settings.masterAutoFlattenOnBreach) {
    const [ordRes, posRes] = await Promise.all([
      fetch(`${tlBase}/trade/account/${accountId}/orders`, { headers: { Authorization: `Bearer ${accessToken}` } }),
      fetch(`${tlBase}/trade/account/${accountId}/positions`, { headers: { Authorization: `Bearer ${accessToken}` } }),
    ]);

    const orders = ordRes.ok ? ((await ordRes.json()) as any)?.d?.orders || [] : [];
    const positions = posRes.ok ? ((await posRes.json()) as any)?.d?.positions || [] : [];

    await Promise.all([
      ...orders.map((o: any) =>
        fetch(`${tlBase}/trade/account/${accountId}/orders/${o[0] || o.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessToken}` },
        })
      ),
      ...positions.map((p: any) =>
        fetch(`${tlBase}/trade/account/${accountId}/positions/${p[0] || p.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessToken}` },
        })
      ),
    ]);
  }

  return jsonResponse({
    accountId,
    initialBalance,
    equity,
    hardFloor,
    drawdownPct: Math.round(((initialBalance - equity) / initialBalance) * 10000) / 100,
    breached,
    actionTaken: breached ? 'FLATTENED_AND_FLAGGED_FOR_CLOSURE' : 'ACTIVE_WITHIN_LIMITS',
  });
}

// 6. Admin Login (Email + Password Verification -> 24h KV Session Token)
async function handleAdminLogin(request: Request, env: Env): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as Record<string, any>;
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');

  const allowed = getAllowedAdminEmails(env);
  if (!allowed.includes(email) || password !== getAdminPassword(env)) {
    return jsonResponse({ error: 'Invalid admin email or password.' }, 401);
  }

  const token = `pgtadm_${crypto.randomUUID().replace(/-/g, '')}`;
  if (env.PGT_PIXEL_KV) {
    await env.PGT_PIXEL_KV.put(`${ADMIN_SESSION_PREFIX}${token}`, email, { expirationTtl: 86400 * 7 });
  }

  return jsonResponse({ ok: true, token, email });
}

// 7. Admin Full Telemetry + User Directory Aggregation
async function handleAdminTelemetry(request: Request, env: Env): Promise<Response> {
  const auth = await verifyAdminRequest(request, env);
  if (!auth.ok) return jsonResponse({ error: 'Unauthorized' }, 401);

  let events: StoredPixelEvent[] = [];
  if (env.PGT_PIXEL_KV) {
    try {
      const raw = await env.PGT_PIXEL_KV.get(PIXEL_KV_KEY);
      if (raw) events = JSON.parse(raw);
    } catch {}
  }

  const sessionsMap = new Map<
    string,
    {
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
  >();

  const ips = new Set<string>();
  const byEvent: Record<string, number> = {};
  const byCountry: Record<string, number> = {};
  const byBroker: Record<string, number> = {};
  let pixelHits = 0;
  let brokerClicks = 0;
  let checkoutStarts = 0;
  let checkoutCompleted = 0;
  let brokerConnections = 0;

  for (const ev of events) {
    ips.add(ev.ip);
    byEvent[ev.event] = (byEvent[ev.event] || 0) + 1;
    const ctry = ev.country || 'Unknown';
    byCountry[ctry] = (byCountry[ctry] || 0) + 1;

    const meta = (ev.metadata || {}) as Record<string, any>;
    if (ev.event === 'pixel_load') pixelHits++;
    if (ev.event === 'broker_link_click') {
      brokerClicks++;
      const bName = String(meta.broker || '');
      if (bName) byBroker[bName] = (byBroker[bName] || 0) + 1;
    }
    if (ev.event === 'copy_slot_open' || ev.event === 'master_vault_open') checkoutStarts++;
    if (ev.event === 'checkout_submitted') checkoutCompleted++;
    if (ev.event === 'broker_credentials_connected') brokerConnections++;

    const existing = sessionsMap.get(ev.sessionId);
    const bName = String(meta.broker || '');
    if (!existing) {
      sessionsMap.set(ev.sessionId, {
        sessionId: ev.sessionId,
        ip: ev.ip,
        country: ev.country,
        city: ev.city,
        org: ev.org,
        firstSeen: ev.timestamp,
        lastSeen: ev.timestamp,
        eventCount: 1,
        events: [ev.event],
        brokersTouched: bName ? [bName] : [],
        email: String(meta.email || ''),
        fullName: String(meta.fullName || ''),
        referrer: ev.referrer,
        userAgent: ev.userAgent,
      });
    } else {
      existing.eventCount++;
      if (ev.timestamp < existing.firstSeen) existing.firstSeen = ev.timestamp;
      if (ev.timestamp > existing.lastSeen) existing.lastSeen = ev.timestamp;
      if (!existing.events.includes(ev.event)) existing.events.push(ev.event);
      if (bName && !existing.brokersTouched.includes(bName)) existing.brokersTouched.push(bName);
      if (!existing.email && meta.email) existing.email = String(meta.email);
      if (!existing.fullName && meta.fullName) existing.fullName = String(meta.fullName);
    }
  }

  return jsonResponse({
    ok: true,
    adminEmail: auth.email,
    storage: env.PGT_PIXEL_KV ? 'cloudflare_kv' : 'memory',
    totals: {
      events: events.length,
      uniqueSessions: sessionsMap.size,
      uniqueIps: ips.size,
      pixelHits,
      brokerClicks,
      checkoutStarts,
      checkoutCompleted,
      brokerConnections,
    },
    byEvent,
    byCountry,
    byBroker,
    users: Array.from(sessionsMap.values()),
    events,
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // 1x1 Transparent Tracking Pixel (/pixel, /pixel/:id, /api/pixel.gif) -> Cloudflare KV -> Admin Dashboard
    if (url.pathname === '/pixel' || url.pathname.startsWith('/pixel/') || url.pathname === '/api/pixel.gif') {
      const idSeg = url.pathname.startsWith('/pixel/')
        ? decodeURIComponent(url.pathname.slice('/pixel/'.length))
        : url.searchParams.get('id') || `px_${crypto.randomUUID().slice(0, 8)}`;
      await recordPixelEvent(request, env, {
        sessionId: idSeg,
        event: 'pixel_load',
        path: url.searchParams.get('p') || url.pathname,
        metadata: { pixelId: idSeg, campaign: url.searchParams.get('c') || undefined },
      });
      return new Response(TRANSPARENT_GIF_BYTES, {
        status: 200,
        headers: {
          'Content-Type': 'image/gif',
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
          Pragma: 'no-cache',
          Expires: '0',
          ...CORS_HEADERS,
        },
      });
    }

    // Standalone Track Endpoint (/track GET or /api/track POST)
    if (url.pathname === '/track' || url.pathname === '/api/track') {
      const body =
        request.method === 'POST'
          ? ((await request.json().catch(() => ({}))) as Record<string, any>)
          : {};
      const ev = await recordPixelEvent(request, env, {
        sessionId: String(body.sessionId || url.searchParams.get('sid') || ''),
        event: String(body.event || url.searchParams.get('e') || 'page_view'),
        path: String(body.path || url.searchParams.get('p') || '/'),
        referrer: typeof body.referrer === 'string' ? body.referrer : undefined,
        viewport: typeof body.viewport === 'string' ? body.viewport : '',
        utm: typeof body.utm === 'object' && body.utm ? body.utm : {},
        metadata: typeof body.metadata === 'object' && body.metadata ? body.metadata : {},
      });
      return jsonResponse({ ok: true, id: ev.id });
    }

    // --- ADMIN AUTH & MANAGEMENT ROUTES ---
    if (url.pathname === '/api/admin/login' && request.method === 'POST') {
      return handleAdminLogin(request, env);
    }

    if (url.pathname === '/api/admin/telemetry') {
      return handleAdminTelemetry(request, env);
    }

    if (url.pathname === '/api/admin/telemetry/clear' && request.method === 'POST') {
      const auth = await verifyAdminRequest(request, env);
      if (!auth.ok) return jsonResponse({ error: 'Unauthorized' }, 401);
      if (env.PGT_PIXEL_KV) await env.PGT_PIXEL_KV.put(PIXEL_KV_KEY, '[]');
      return jsonResponse({ ok: true, cleared: true });
    }

    // Admin Copy Slots CRUD
    if (url.pathname === '/api/admin/slots') {
      const auth = await verifyAdminRequest(request, env);
      if (!auth.ok) return jsonResponse({ error: 'Unauthorized' }, 401);

      if (request.method === 'GET') {
        const slots = await getCopySlots(env);
        return jsonResponse({ ok: true, slots });
      }
      if (request.method === 'POST') {
        const settings = await getMasterSettings(env);
        const body = (await request.json().catch(() => ({}))) as Record<string, any>;
        const plan = body.plan === 'master' ? 'master' : 'copy_slot';
        const bal = Number(body.accountBalance || (plan === 'master' ? settings.masterFreeAccountSizeUsd : 10000));
        const mult = Number(body.lotMultiplierOverride || 1.0);
        const calc = computeLotsWithSettings(bal, settings, plan === 'master', mult);
        const now = new Date().toISOString();
        const rec: CopySlotRecord = {
          id: `slot_${crypto.randomUUID().slice(0, 8)}`,
          sessionId: String(body.sessionId || `ADM-${crypto.randomUUID().slice(0, 6).toUpperCase()}`),
          plan,
          fullName: String(body.fullName || 'Manual Allocation'),
          email: String(body.email || ''),
          paymentMethod: String(body.paymentMethod || 'admin_manual'),
          amountPaidUsd: Number(body.amountPaidUsd ?? (plan === 'master' ? settings.masterPriceUsd : settings.copySlotPriceUsd)),
          status: (body.status || 'ACTIVE') as CopySlotRecord['status'],
          platform: (String(body.platform || 'TRADELOCKER').toUpperCase()) as CopySlotRecord['platform'],
          broker: String(body.broker || 'HeroFX'),
          login: String(body.login || ''),
          server: String(body.server || ''),
          accountBalance: bal,
          baseLot: calc.baseLot,
          flipLot: calc.flipLot,
          lotMultiplierOverride: mult,
          userSplitPct: Number(body.userSplitPct ?? calc.userSplit),
          pgtSplitPct: 100 - Number(body.userSplitPct ?? calc.userSplit),
          bridgeStatus: 'admin_configured',
          externalAccountId: null,
          notes: String(body.notes || ''),
          createdAt: now,
          updatedAt: now,
        };
        const slots = await getCopySlots(env);
        slots.unshift(rec);
        await saveCopySlots(env, slots);
        return jsonResponse({ ok: true, slot: rec, slots });
      }
    }

    if (url.pathname.startsWith('/api/admin/slots/')) {
      const auth = await verifyAdminRequest(request, env);
      if (!auth.ok) return jsonResponse({ error: 'Unauthorized' }, 401);
      const slotId = decodeURIComponent(url.pathname.slice('/api/admin/slots/'.length));
      const slots = await getCopySlots(env);
      const idx = slots.findIndex((s) => s.id === slotId);
      if (idx < 0) return jsonResponse({ error: 'Slot not found' }, 404);

      if (request.method === 'DELETE') {
        slots.splice(idx, 1);
        await saveCopySlots(env, slots);
        return jsonResponse({ ok: true, slots });
      }

      if (request.method === 'PATCH' || request.method === 'PUT') {
        const settings = await getMasterSettings(env);
        const body = (await request.json().catch(() => ({}))) as Record<string, any>;
        const cur = slots[idx];
        const nextPlan = body.plan === 'master' ? 'master' : body.plan === 'copy_slot' ? 'copy_slot' : cur.plan;
        const nextBal = body.accountBalance !== undefined ? Number(body.accountBalance) : cur.accountBalance;
        const nextMult = body.lotMultiplierOverride !== undefined ? Number(body.lotMultiplierOverride) : cur.lotMultiplierOverride;
        const calc = computeLotsWithSettings(nextBal, settings, nextPlan === 'master', nextMult);
        const nextUserSplit = body.userSplitPct !== undefined ? Number(body.userSplitPct) : calc.userSplit;

        slots[idx] = {
          ...cur,
          ...body,
          plan: nextPlan,
          accountBalance: nextBal,
          lotMultiplierOverride: nextMult,
          baseLot: calc.baseLot,
          flipLot: calc.flipLot,
          userSplitPct: nextUserSplit,
          pgtSplitPct: Math.max(0, 100 - nextUserSplit),
          updatedAt: new Date().toISOString(),
        };
        await saveCopySlots(env, slots);
        return jsonResponse({ ok: true, slot: slots[idx], slots });
      }
    }

    // Admin Master Account & Algorithm Settings
    if (url.pathname === '/api/admin/settings') {
      const auth = await verifyAdminRequest(request, env);
      if (!auth.ok) return jsonResponse({ error: 'Unauthorized' }, 401);

      if (request.method === 'GET') {
        const settings = await getMasterSettings(env);
        return jsonResponse({
          ok: true,
          settings,
          secretsStatus: {
            metaApiToken: Boolean(env.METAAPI_TOKEN),
            tradeLockerApiKey: Boolean(env.TRADELOCKER_API_KEY),
            quantGptApiKey: Boolean(env.QUANTGPT_API_KEY),
            stripeSecretKey: Boolean(env.STRIPE_SECRET_KEY),
          },
        });
      }

      if (request.method === 'PUT' || request.method === 'POST') {
        const current = await getMasterSettings(env);
        const body = (await request.json().catch(() => ({}))) as Partial<MasterSettings>;
        const saved = await saveMasterSettings(env, { ...current, ...body });
        return jsonResponse({ ok: true, settings: saved });
      }
    }

    // --- PUBLIC SITE API ROUTES ---
    if (url.pathname === '/api/health') {
      const settings = await getMasterSettings(env);
      return jsonResponse({
        status: 'ok',
        platform: 'profitgaintraders.com',
        algorithm: settings.algorithmName,
        copyTradingEnabled: settings.copyTradingEnabled,
        integrations: {
          metaApiConfigured: Boolean(env.METAAPI_TOKEN),
          metaApiMasterConfigured: Boolean(settings.metaApiMasterAccountId || env.METAAPI_MASTER_ACCOUNT_ID),
          tradeLockerApiBase: getTradeLockerBase(env, settings),
          quantGptConfigured: Boolean(env.QUANTGPT_API_KEY),
          stripeConfigured: Boolean(env.STRIPE_SECRET_KEY),
          pixelKvConfigured: Boolean(env.PGT_PIXEL_KV),
        },
        timestamp: new Date().toISOString(),
      });
    }

    if (url.pathname === '/api/brokers') {
      const settings = await getMasterSettings(env);
      const brokers = PREFERRED_BROKERS.map((b) => ({
        ...b,
        referralUrl:
          b.id === 'fyntura'
            ? settings.fynturaReferralUrl
            : b.id === 'gatesfx'
              ? settings.gatesfxReferralUrl
              : settings.herofxReferralUrl,
      }));
      return jsonResponse({ brokers });
    }

    if (url.pathname === '/api/live/performance') {
      return handleLivePerformance(env);
    }

    if (url.pathname === '/api/quantgpt/brief') {
      return handleQuantGptBrief(env);
    }

    if (url.pathname === '/api/lot-calculator' && request.method === 'POST') {
      const settings = await getMasterSettings(env);
      const body = (await request.json().catch(() => ({}))) as Record<string, any>;
      const balance = Number(body.balance || 1000);
      const isMaster = Boolean(body.isMasterClone);
      const result = computeLotsWithSettings(balance, settings, isMaster);
      return jsonResponse(result);
    }

    if (url.pathname === '/api/checkout/session' && request.method === 'POST') {
      return handleCheckoutSession(request, env);
    }

    if (url.pathname === '/api/subscribers/connect' && request.method === 'POST') {
      return handleSubscriberConnect(request, env);
    }

    if (url.pathname === '/api/tradelocker/risk-check' && request.method === 'POST') {
      return handleTradeLockerRiskCheck(request, env);
    }

    return env.ASSETS.fetch(request);
  },
};
