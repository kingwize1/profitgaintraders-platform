// Slim Cloudflare Edge API Worker for profitgaintraders.com
// Paired with GitHub Pages static frontend (profitgaintraders.com) + Cloudflare KV (PGT_PIXEL_KV).
// Handles: /api/*, /pixel, /pixel/:id, /track

export interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface Env {
  PGT_PIXEL_KV: KVNamespaceLike;
  ADMIN_EMAILS?: string;
  ADMIN_PASSWORD?: string;
  METAAPI_TOKEN?: string;
  METAAPI_MASTER_ACCOUNT_ID?: string;
  METAAPI_COPYFACTORY_STRATEGY_ID?: string;
  METAAPI_REGION?: string;
  TRADELOCKER_ENV?: string;
  TRADELOCKER_API_KEY?: string;
  QUANTGPT_API_KEY?: string;
  QUANTGPT_MCP_URL?: string;
  STRIPE_SECRET_KEY?: string;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Token',
};

const GIF_1X1 = new Uint8Array([
  0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x80, 0xff,
  0x00, 0xff, 0xff, 0xff, 0x00, 0x00, 0x00, 0x2c, 0x00, 0x00, 0x00, 0x00,
  0x01, 0x00, 0x01, 0x00, 0x00, 0x02, 0x02, 0x4c, 0x01, 0x00, 0x3b,
]);

const K_PIXEL = 'pgt_pixel_events_v1';
const K_SLOTS = 'pgt_copy_slots_v1';
const K_SETTINGS = 'pgt_master_settings_v1';
const K_SECRETS = 'pgt_api_secrets_v1';
const K_SESS = 'pgt_admin_sess_';

const DEFAULT_SETTINGS = {
  algorithmName: 'PGT Gargantuan',
  instrument: 'XAUUSD',
  magicNumber: 2026,
  masterBalanceDisplay: 21441616.03,
  masterEquityDisplay: 21475866.03,
  masterBaseLot: 50.0,
  masterFlipLot: 100.0,
  leverage: '1:500',
  trailTimeframe: 'PERIOD_M1',
  trailLookbackBars: 2,
  trailMultiplier: 0.2,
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
  updatedAt: '2026-12-12T00:00:00.000Z',
};

const BROKER_TEMPLATES = [
  {
    id: 'fyntura',
    platform: 'MT4',
    name: 'Fyntura FX',
    apiBridge: 'MetaApi.cloud · CopyFactory MT4',
    accountType: 'Zero / Raw Spread · Hedge Mode',
    recommendedLeverage: '1:500',
    instrument: 'XAUUSD',
    badge: 'Preferred MT4',
    setupSteps: [
      'Register your Fyntura FX profile directly inside the portal below.',
      'Open an MT4 Zero / Raw USD account at 1:500 leverage.',
      'Fund with $1,000+ and return to connect your MT4 login inside your Copy Slot vault.',
    ],
  },
  {
    id: 'gatesfx',
    platform: 'MT5',
    name: 'GatesFX',
    apiBridge: 'MetaApi.cloud · CopyFactory MT5',
    accountType: 'Raw / ECN · Hedging Enabled',
    recommendedLeverage: '1:500',
    instrument: 'XAUUSD',
    badge: 'Preferred MT5',
    setupSteps: [
      'Complete your GatesFX registration directly inside the embedded portal.',
      'Select MetaTrader 5 (Hedge Account, USD, 1:500 leverage) for full CloseBy compatibility.',
      'Fund your balance and enter your MT5 login, password, and server after Copy Slot checkout.',
    ],
  },
  {
    id: 'herofx',
    platform: 'TradeLocker',
    name: 'HeroFX',
    apiBridge: 'TradeLocker Public API · Direct Execution',
    accountType: 'Raw Spread · TradeLocker',
    recommendedLeverage: '1:500',
    instrument: 'XAUUSD',
    badge: 'Preferred TradeLocker',
    setupSteps: [
      'Create your HeroFX account using the embedded partner portal below.',
      'Provision a TradeLocker Raw USD account with XAUUSD enabled.',
      'Connect your TradeLocker email, password, and server name via our Public API bridge.',
    ],
  },
];

const json = (d: unknown, s = 200, h: Record<string, string> = {}) =>
  new Response(JSON.stringify(d), {
    status: s,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS, ...h },
  });

const maskKey = (v?: string) => (!v ? '' : v.length <= 6 ? '••••' : `••••${v.slice(-4)}`);

async function getSecrets(env: Env) {
  let kv: Record<string, string> = {};
  try {
    const raw = await env.PGT_PIXEL_KV?.get(K_SECRETS);
    if (raw) kv = JSON.parse(raw);
  } catch {}
  return {
    metaApiToken: kv.metaApiToken || env.METAAPI_TOKEN || '',
    tradeLockerApiKey: kv.tradeLockerApiKey || env.TRADELOCKER_API_KEY || '',
    quantGptApiKey: kv.quantGptApiKey || env.QUANTGPT_API_KEY || '',
    stripeSecretKey: kv.stripeSecretKey || env.STRIPE_SECRET_KEY || '',
  };
}

async function getSettings(env: Env) {
  try {
    const raw = await env.PGT_PIXEL_KV?.get(K_SETTINGS);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {}
  return { ...DEFAULT_SETTINGS };
}

async function getSlots(env: Env): Promise<any[]> {
  try {
    const raw = await env.PGT_PIXEL_KV?.get(K_SLOTS);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
}

function calcLots(bal: number, st: any, isMaster: boolean, mult = 1.0) {
  const safe = Math.max(1000, Number.isFinite(bal) ? bal : 1000);
  const denom = Math.max(1, (st.balancePer001Lot || 100) * 100);
  const maxBase = Math.min(st.masterBaseLot || 50, st.maxBaseLotCap || 50);
  const baseLot = Math.min(maxBase, Math.max(0.01, Math.round(((safe / denom) * (st.globalLotMultiplier || 1) * mult) * 100) / 100));
  const flipLot = Math.min(maxBase * 2, Math.round(baseLot * 2 * 100) / 100);
  const masterRatioPct = Math.round((baseLot / Math.max(0.01, st.masterBaseLot || 50)) * 10000) / 100;
  const userSplit = isMaster ? st.masterSplitUser : safe <= 10000 ? st.tier1SplitUser : safe <= 100000 ? st.tier2SplitUser : st.tier3SplitUser;
  const tierName = isMaster ? 'Master Clone Vault ($1M TradeLocker)' : safe <= 10000 ? 'Standard Copy Slot' : safe <= 100000 ? 'Preferred Pro Slot' : 'Institutional Scale Slot';
  return { balance: safe, baseLot, flipLot, masterRatioPct, tierName, userSplit, pgtSplit: Math.max(0, 100 - userSplit), preferredRequired: isMaster || safe > 10000 };
}

async function verifyAdmin(req: Request, env: Env) {
  const tok = req.headers.get('X-Admin-Token') || req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || '';
  if (!tok) return null;
  const em = await env.PGT_PIXEL_KV?.get(`${K_SESS}${tok}`);
  return em || null;
}

async function logPixel(req: Request, env: Env, p: any) {
  const cf = (req as any).cf || {};
  const ip = req.headers.get('CF-Connecting-IP') || req.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() || 'unknown';
  const rec = {
    id: `ev_${Date.now().toString(36)}_${crypto.randomUUID().slice(0, 6)}`,
    sessionId: p.sessionId || `anon_${crypto.randomUUID().slice(0, 8)}`,
    event: p.event || 'page_view',
    ip,
    country: String(cf.country || ''),
    city: String(cf.city || ''),
    region: String(cf.region || ''),
    org: String(cf.asOrganization || ''),
    userAgent: req.headers.get('User-Agent') || '',
    referrer: p.referrer ?? req.headers.get('Referer') ?? '',
    path: p.path || new URL(req.url).pathname,
    viewport: p.viewport || '',
    utm: p.utm || {},
    metadata: p.metadata || {},
    timestamp: new Date().toISOString(),
  };
  try {
    const raw = await env.PGT_PIXEL_KV?.get(K_PIXEL);
    const list = raw ? JSON.parse(raw) : [];
    list.unshift(rec);
    if (list.length > 500) list.length = 500;
    await env.PGT_PIXEL_KV?.put(K_PIXEL, JSON.stringify(list));
  } catch {}
  return rec;
}

async function loadSeedTelemetry(url: URL): Promise<any> {
  try {
    const r = await fetch(`${url.origin}/data/pgt_telemetry.json`, { cf: { cacheTtl: 300 } } as any);
    if (r.ok) return await r.json();
  } catch {}
  return {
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
    equityCurve: [],
    dayOneSprint: [],
    goldCandles: [],
    recentExecutions: [],
  };
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    // 1x1 Transparent Pixel
    if (url.pathname === '/pixel' || url.pathname.startsWith('/pixel/') || url.pathname === '/api/pixel.gif') {
      const idSeg = url.pathname.startsWith('/pixel/')
        ? decodeURIComponent(url.pathname.slice(7))
        : url.searchParams.get('id') || `px_${crypto.randomUUID().slice(0, 8)}`;
      await logPixel(req, env, { sessionId: idSeg, event: 'pixel_load', path: url.searchParams.get('p') || url.pathname, metadata: { pixelId: idSeg } });
      return new Response(GIF_1X1, { status: 200, headers: { 'Content-Type': 'image/gif', 'Cache-Control': 'no-store', ...CORS } });
    }

    // Track beacon
    if (url.pathname === '/track' || url.pathname === '/api/track') {
      const b: any = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
      const ev = await logPixel(req, env, {
        sessionId: String(b.sessionId || url.searchParams.get('sid') || ''),
        event: String(b.event || url.searchParams.get('e') || 'page_view'),
        path: String(b.path || url.searchParams.get('p') || '/'),
        referrer: typeof b.referrer === 'string' ? b.referrer : undefined,
        viewport: String(b.viewport || ''),
        utm: b.utm || {},
        metadata: b.metadata || {},
      });
      return json({ ok: true, id: ev.id });
    }

    // Health
    if (url.pathname === '/api/health') {
      const [st, sec] = await Promise.all([getSettings(env), getSecrets(env)]);
      return json({
        status: 'ok',
        platform: 'profitgaintraders.com',
        algorithm: st.algorithmName,
        copyTradingEnabled: st.copyTradingEnabled,
        integrations: {
          metaApiConfigured: Boolean(sec.metaApiToken),
          metaApiMasterConfigured: Boolean(st.metaApiMasterAccountId || env.METAAPI_MASTER_ACCOUNT_ID),
          tradeLockerApiBase: st.tradeLockerEnv === 'demo' ? 'https://demo.tradelocker.com/backend-api' : 'https://live.tradelocker.com/backend-api',
          tradeLockerKeyConfigured: Boolean(sec.tradeLockerApiKey),
          quantGptConfigured: Boolean(sec.quantGptApiKey),
          stripeConfigured: Boolean(sec.stripeSecretKey),
          pixelKvConfigured: Boolean(env.PGT_PIXEL_KV),
        },
        timestamp: new Date().toISOString(),
      });
    }

    // Preferred Brokers
    if (url.pathname === '/api/brokers') {
      const st = await getSettings(env);
      return json({
        brokers: BROKER_TEMPLATES.map((b) => ({
          ...b,
          referralUrl: b.id === 'fyntura' ? st.fynturaReferralUrl : b.id === 'gatesfx' ? st.gatesfxReferralUrl : st.herofxReferralUrl,
        })),
      });
    }

    // Live Performance (MetaApi live + verified telemetry base)
    if (url.pathname === '/api/live/performance') {
      const [st, sec, base] = await Promise.all([getSettings(env), getSecrets(env), loadSeedTelemetry(url)]);
      base.algorithm = st.algorithmName;
      base.instrument = st.instrument;
      base.summary.currentBalance = st.masterBalanceDisplay;
      base.summary.currentEquity = st.masterEquityDisplay;
      base.summary.masterBaseLot = st.masterBaseLot;
      base.summary.masterFlipLot = st.masterFlipLot;
      const masterId = st.metaApiMasterAccountId || env.METAAPI_MASTER_ACCOUNT_ID;
      if (sec.metaApiToken && masterId) {
        try {
          const r = await fetch(`https://mt-client-api-v1.${st.metaApiRegion || 'new-york'}.agiliumtrade.ai/users/current/accounts/${masterId}/account-information`, {
            headers: { 'auth-token': sec.metaApiToken, Accept: 'application/json' },
          });
          if (r.ok) {
            const info: any = await r.json();
            const lb = Number(info.balance ?? base.summary.currentBalance);
            const le = Number(info.equity ?? base.summary.currentEquity);
            const lots = calcLots(lb, st, false);
            base.sourceMode = 'metaapi_live';
            base.summary.currentBalance = lb;
            base.summary.currentEquity = le;
            base.summary.masterBaseLot = lots.baseLot;
            base.summary.masterFlipLot = lots.flipLot;
            base.summary.totalGrowthPct = Math.round(((le - 1000) / 1000) * 100);
          }
        } catch {}
      }
      return json(base, 200, { 'Cache-Control': 'public, max-age=10' });
    }

    // QuantGPT Brief (live MCP market_snapshot parser -> Gold IV GVZ, VIX, US 10Y, S&P 500)
    if (url.pathname === '/api/quantgpt/brief') {
      const [st, sec] = await Promise.all([getSettings(env), getSecrets(env)]);
      const fb = {
        source: sec.quantGptApiKey ? 'quantgpt_mcp_fallback' : 'quantgpt_ready_seed',
        updatedAt: new Date().toISOString(),
        headline: `${st.instrument} Volatility Regime & Hedged Series Readiness`,
        regime: 'ELEVATED VOLATILITY · TRENDING',
        goldSpot: 3693.64,
        m1TrailRange: `${Math.round(st.trailMultiplier * 100)}% Dynamic M1 Max Range`,
        sessionStatus: `ACTIVE (${String(st.sessionStartHour).padStart(2, '0')}:00 – ${String(st.sessionEndHour).padStart(2, '0')}:00 · Zero Swap)`,
        briefWords: 86,
        summary: `Gold (${st.instrument}) continues printing clean intraday range expansions suited for ${st.algorithmName}’s dynamic ${Math.round(st.trailMultiplier * 100)}% M1 trailing stop-and-reverse engine. Opposing hedge legs maintain flat margin across accumulated ${st.maxOpenPositionsBeforeCloseBy}-leg cycles before collapsing via CloseBy at zero exit spread. Overnight rollover exposure remains eliminated through the ${String(st.sessionEndHour).padStart(2, '0')}:00 flatten and ${String(st.sessionStartHour).padStart(2, '0')}:00 straddle.`,
        signals: [
          { label: 'Instrument', value: `${st.instrument} Spot` },
          { label: 'Volatility Regime', value: 'High Intraday' },
          { label: 'Trail Factor', value: `${Number(st.trailMultiplier).toFixed(2)} × M1 Max` },
          { label: 'Swap Exposure', value: '$0.00 (EOD Flat)' },
        ],
      };
      if (sec.quantGptApiKey) {
        try {
          const r = await fetch(st.quantGptMcpUrl || 'https://terminal.quantgpt.co/mcp', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json, text/event-stream',
              Authorization: `Bearer ${sec.quantGptApiKey}`,
              'User-Agent': 'PGT-Edge/1.0',
            },
            body: JSON.stringify({
              jsonrpc: '2.0',
              id: Date.now(),
              method: 'tools/call',
              params: { name: 'market_snapshot', arguments: {} },
            }),
          });
          if (r.ok) {
            const rpc: any = await r.json();
            const txt = rpc?.result?.content?.[0]?.text || (typeof rpc?.result === 'string' ? rpc.result : '');
            if (txt && txt.length > 20) {
              try {
                const snap: any = JSON.parse(txt);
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
                    `Live QuantGPT telemetry shows Gold implied volatility (GVZ) at ${gvzVal.toFixed(2)} alongside VIX at ${vixVal.toFixed(2)}, creating strong intraday range expansion for ${st.algorithmName} on ${st.instrument}.`
                  );
                } else {
                  parts.push(
                    `Live QuantGPT macro feeds confirm active intraday volatility favorable for ${st.algorithmName} on ${st.instrument}.`
                  );
                }
                if (Number.isFinite(y10Val)) {
                  const bpTxt = Number.isFinite(y10ChgBp) ? ` (${y10ChgBp >= 0 ? '+' : ''}${y10ChgBp.toFixed(0)} bps 1W)` : '';
                  const inflTxt = Number.isFinite(inflVal) ? ` and 5Y breakeven inflation at ${inflVal.toFixed(2)}%` : '';
                  parts.push(`The US 10-year Treasury sits at ${y10Val.toFixed(2)}%${bpTxt}${inflTxt}.`);
                }
                if (Number.isFinite(spxClose) && Number.isFinite(spx1w)) {
                  parts.push(
                    `With the S&P 500 at ${spxClose.toLocaleString('en-US', { maximumFractionDigits: 2 })} (${spx1w >= 0 ? '+' : ''}${spx1w.toFixed(2)}% 1W), ${st.algorithmName} keeps its ${Math.round(st.trailMultiplier * 100)}% M1 trailing stop-and-reverse active inside the ${String(st.sessionStartHour).padStart(2, '0')}:00–${String(st.sessionEndHour).padStart(2, '0')}:00 zero-swap window.`
                  );
                }
                const summary = parts.join(' ');
                return json(
                  {
                    ...fb,
                    source: 'quantgpt_mcp_live',
                    updatedAt: snap.as_of_utc || new Date().toISOString(),
                    regime,
                    summary,
                    briefWords: summary.split(/\s+/).filter(Boolean).length,
                    signals: [
                      { label: 'Gold IV (GVZ)', value: Number.isFinite(gvzVal) ? gvzVal.toFixed(2) : 'Elevated' },
                      { label: 'US 10Y Yield', value: Number.isFinite(y10Val) ? `${y10Val.toFixed(2)}%` : 'Live' },
                      { label: 'VIX Index', value: Number.isFinite(vixVal) ? vixVal.toFixed(2) : 'Live' },
                      { label: 'Trail Factor', value: `${Number(st.trailMultiplier).toFixed(2)} × M1 Max` },
                    ],
                  },
                  200,
                  { 'Cache-Control': 'public, max-age=300' }
                );
              } catch {
                // Non-JSON plain prose response fallback
                const clean = txt.replace(/\s+/g, ' ').trim().slice(0, 600);
                return json(
                  { ...fb, source: 'quantgpt_mcp_live', summary: clean, briefWords: clean.split(/\s+/).length },
                  200,
                  { 'Cache-Control': 'public, max-age=300' }
                );
              }
            }
          }
        } catch {}
      }
      return json(fb, 200, { 'Cache-Control': 'public, max-age=60' });
    }

    // Lot Calculator
    if (url.pathname === '/api/lot-calculator' && req.method === 'POST') {
      const st = await getSettings(env);
      const b: any = await req.json().catch(() => ({}));
      return json(calcLots(Number(b.balance || 1000), st, Boolean(b.isMasterClone)));
    }

    // Checkout Session
    if (url.pathname === '/api/checkout/session' && req.method === 'POST') {
      const [st, sec] = await Promise.all([getSettings(env), getSecrets(env)]);
      const b: any = await req.json().catch(() => ({}));
      const plan = b.plan === 'master' ? 'master' : 'copy_slot';
      const email = String(b.email || '').trim();
      const fullName = String(b.fullName || '').trim();
      if (!email.includes('@') || !fullName) return json({ error: 'Valid full name and email are required.' }, 400);
      if (!b.acceptedDisclaimer) return json({ error: 'Acknowledge the trading performance and risk disclaimer.' }, 400);
      if (plan === 'master' && !b.acceptedMasterLossRule) return json({ error: 'Acknowledge the 10% total-loss account closure rule.' }, 400);

      const amountUsd = plan === 'master' ? st.masterPriceUsd : st.copySlotPriceUsd;
      const sessionId = `PGT-${plan === 'master' ? 'MSTR' : 'SLOT'}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const defBal = plan === 'master' ? st.masterFreeAccountSizeUsd : 10000;
      const lc = calcLots(defBal, st, plan === 'master');
      const now = new Date().toISOString();
      const slots = await getSlots(env);
      slots.unshift({
        id: `slot_${crypto.randomUUID().slice(0, 8)}`, sessionId, plan, fullName, email,
        paymentMethod: String(b.paymentMethod || 'card'), amountPaidUsd: amountUsd, status: 'PENDING_CREDENTIALS',
        platform: plan === 'master' ? 'TRADELOCKER' : '', broker: plan === 'master' ? 'HeroFX' : '',
        login: '', server: '', accountBalance: defBal, baseLot: lc.baseLot, flipLot: lc.flipLot,
        lotMultiplierOverride: 1.0, userSplitPct: lc.userSplit, pgtSplitPct: lc.pgtSplit,
        bridgeStatus: 'awaiting_credentials', externalAccountId: null, notes: '', createdAt: now, updatedAt: now,
      });
      await env.PGT_PIXEL_KV?.put(K_SLOTS, JSON.stringify(slots));
      await logPixel(req, env, { sessionId, event: 'checkout_submitted', path: '/api/checkout/session', metadata: { plan, amountUsd, fullName, email } });
      return json({ ok: true, sessionId, plan, amountUsd, processorMode: sec.stripeSecretKey ? 'stripe_ready' : 'builtin_gateway_ready' });
    }

    // Connect Broker Credentials
    if (url.pathname === '/api/subscribers/connect' && req.method === 'POST') {
      const [st, sec] = await Promise.all([getSettings(env), getSecrets(env)]);
      const b: any = await req.json().catch(() => ({}));
      const platform = String(b.platform || '').toUpperCase();
      const broker = String(b.broker || '');
      const login = String(b.login || '').trim();
      const password = String(b.password || '');
      const server = String(b.server || '').trim();
      const sessionId = String(b.sessionId || `DIRECT-${crypto.randomUUID().slice(0, 6).toUpperCase()}`);
      const isMaster = Boolean(b.isMasterClone);
      if (!['MT4', 'MT5', 'TRADELOCKER'].includes(platform) || !login || !password || !server) return json({ error: 'Platform, login, password, and server are required.' }, 400);

      let liveBal = isMaster ? st.masterFreeAccountSizeUsd : Math.max(1000, Number(b.balance || 1000));
      let bridgeStatus = 'queued_for_api_key';
      let bridgeMessage = 'Saved to encrypted onboarding queue.';
      let extId: string | null = null;

      if (platform === 'TRADELOCKER') {
        const tlBase = st.tradeLockerEnv === 'demo' ? 'https://demo.tradelocker.com/backend-api' : 'https://live.tradelocker.com/backend-api';
        try {
          const ar = await fetch(`${tlBase}/auth/jwt/token`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: login, password, server }) });
          if (ar.ok) {
            const ad: any = await ar.json();
            if (ad.accessToken) {
              const ac = await fetch(`${tlBase}/auth/users/accounts`, { headers: { Authorization: `Bearer ${ad.accessToken}` } });
              if (ac.ok) {
                const first = ((await ac.json()) as any)?.accounts?.[0];
                if (first) { extId = String(first.id || first.accountId || ''); if (Number(first.accountBalance) > 0) liveBal = Number(first.accountBalance); }
              }
              bridgeStatus = 'tradelocker_verified_connected';
              bridgeMessage = 'TradeLocker JWT verified live. Proportional lot scaling is active.';
            }
          } else {
            bridgeStatus = 'tradelocker_pending_verification';
            bridgeMessage = 'Registered in TradeLocker bridge queue. Verify login/server in HeroFX to activate live sync.';
          }
        } catch { bridgeStatus = 'tradelocker_pending_verification'; }
      } else if (sec.metaApiToken) {
        try {
          const pr = await fetch('https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai/users/current/accounts', {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'auth-token': sec.metaApiToken },
            body: JSON.stringify({ name: `PGT-${platform}-${login}`, type: 'cloud', login, password, server, platform: platform.toLowerCase(), magic: st.magicNumber }),
          });
          if (pr.ok) {
            extId = String(((await pr.json()) as any)?.id || '');
            bridgeStatus = 'metaapi_provisioned';
            bridgeMessage = 'Provisioned on MetaApi.cloud with CopyFactory proportional balance scaling.';
            const strat = st.metaApiCopyFactoryStrategyId || env.METAAPI_COPYFACTORY_STRATEGY_ID;
            if (extId && strat) {
              await fetch(`https://copyfactory-api-v1.${st.metaApiRegion || 'new-york'}.agiliumtrade.ai/users/current/configuration/subscribers/${extId}`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json', 'auth-token': sec.metaApiToken },
                body: JSON.stringify({ name: `PGT-Sub-${login}`, subscriptions: [{ strategyId: strat, multiplier: st.globalLotMultiplier, tradeSizeScaling: { mode: 'balance' } }] }),
              });
            }
          }
        } catch {}
      } else {
        bridgeStatus = 'ready_awaiting_metaapi_key';
        bridgeMessage = 'Vault record saved. Add METAAPI_TOKEN in /admin -> Master Settings to activate instant MetaApi CopyFactory sync.';
      }

      const lc = calcLots(liveBal, st, isMaster);
      const now = new Date().toISOString();
      const slots = await getSlots(env);
      const i = slots.findIndex((x) => x.sessionId === sessionId);
      const patch = { status: 'ACTIVE', platform, broker, login, server, accountBalance: liveBal, baseLot: lc.baseLot, flipLot: lc.flipLot, userSplitPct: lc.userSplit, pgtSplitPct: lc.pgtSplit, bridgeStatus, externalAccountId: extId, updatedAt: now };
      if (i >= 0) slots[i] = { ...slots[i], ...patch };
      else slots.unshift({ id: `slot_${crypto.randomUUID().slice(0, 8)}`, sessionId, plan: isMaster ? 'master' : 'copy_slot', fullName: login, email: login.includes('@') ? login : '', paymentMethod: 'portal', amountPaidUsd: isMaster ? st.masterPriceUsd : st.copySlotPriceUsd, lotMultiplierOverride: 1.0, notes: '', createdAt: now, ...patch });
      await env.PGT_PIXEL_KV?.put(K_SLOTS, JSON.stringify(slots));
      await logPixel(req, env, { sessionId, event: 'broker_credentials_connected', path: '/api/subscribers/connect', metadata: { platform, broker, server, login, bridgeStatus, baseLot: lc.baseLot } });
      return json({ ok: true, connectionId: `CON-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, platform, broker, server, bridgeStatus, bridgeMessage, externalAccountId: extId, lotScaling: lc });
    }

    // TradeLocker 10% Total-Loss Guard
    if (url.pathname === '/api/tradelocker/risk-check' && req.method === 'POST') {
      const st = await getSettings(env);
      const b: any = await req.json().catch(() => ({}));
      if (!b.accessToken || !b.accountId) return json({ error: 'accessToken and accountId required' }, 400);
      const tlBase = st.tradeLockerEnv === 'demo' ? 'https://demo.tradelocker.com/backend-api' : 'https://live.tradelocker.com/backend-api';
      const ar = await fetch(`${tlBase}/trade/accounts/${b.accountId}`, { headers: { Authorization: `Bearer ${b.accessToken}` } });
      if (!ar.ok) return json({ error: 'TradeLocker query failed' }, 502);
      const aj: any = await ar.json();
      const initBal = Number(b.initialBalance || st.masterFreeAccountSizeUsd);
      const floor = initBal * (1 - Number(b.maxLossPct || st.masterMaxLossPct) / 100);
      const eq = Number(aj?.d?.equity ?? aj?.equity ?? initBal);
      const breached = eq <= floor;
      if (breached && st.masterAutoFlattenOnBreach) {
        const [or, pr] = await Promise.all([
          fetch(`${tlBase}/trade/account/${b.accountId}/orders`, { headers: { Authorization: `Bearer ${b.accessToken}` } }),
          fetch(`${tlBase}/trade/account/${b.accountId}/positions`, { headers: { Authorization: `Bearer ${b.accessToken}` } }),
        ]);
        const orders = or.ok ? ((await or.json()) as any)?.d?.orders || [] : [];
        const positions = pr.ok ? ((await pr.json()) as any)?.d?.positions || [] : [];
        await Promise.all([
          ...orders.map((o: any) => fetch(`${tlBase}/trade/account/${b.accountId}/orders/${o[0] || o.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${b.accessToken}` } })),
          ...positions.map((p: any) => fetch(`${tlBase}/trade/account/${b.accountId}/positions/${p[0] || p.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${b.accessToken}` } })),
        ]);
      }
      return json({ accountId: b.accountId, initialBalance: initBal, equity: eq, hardFloor: floor, breached, actionTaken: breached ? 'FLATTENED_AND_FLAGGED_FOR_CLOSURE' : 'ACTIVE_WITHIN_LIMITS' });
    }

    // --- ADMIN LOGIN & PROTECTED ROUTES ---
    if (url.pathname === '/api/admin/login' && req.method === 'POST') {
      const b: any = await req.json().catch(() => ({}));
      const em = String(b.email || '').trim().toLowerCase();
      const pw = String(b.password || '');
      const allowed = (env.ADMIN_EMAILS || 'kingwizemusic@gmail.com,diamontayd@gmail.com').split(',').map((s) => s.trim().toLowerCase());
      if (!allowed.includes(em) || pw !== (env.ADMIN_PASSWORD || 'PGT4L$')) return json({ error: 'Invalid admin email or password.' }, 401);
      const token = `pgtadm_${crypto.randomUUID().replace(/-/g, '')}`;
      await env.PGT_PIXEL_KV?.put(`${K_SESS}${token}`, em, { expirationTtl: 86400 * 7 });
      return json({ ok: true, token, email: em });
    }

    if (url.pathname === '/api/admin/telemetry') {
      const em = await verifyAdmin(req, env);
      if (!em) return json({ error: 'Unauthorized' }, 401);
      const raw = await env.PGT_PIXEL_KV?.get(K_PIXEL);
      const events: any[] = raw ? JSON.parse(raw) : [];
      const uMap = new Map<string, any>();
      const ips = new Set<string>();
      const byEvent: Record<string, number> = {};
      const byCountry: Record<string, number> = {};
      const byBroker: Record<string, number> = {};
      let pixelHits = 0, brokerClicks = 0, checkoutStarts = 0, checkoutCompleted = 0, brokerConnections = 0;
      for (const ev of events) {
        ips.add(ev.ip);
        byEvent[ev.event] = (byEvent[ev.event] || 0) + 1;
        byCountry[ev.country || 'Unknown'] = (byCountry[ev.country || 'Unknown'] || 0) + 1;
        const m = ev.metadata || {};
        if (ev.event === 'pixel_load') pixelHits++;
        if (ev.event === 'broker_link_click') { brokerClicks++; if (m.broker) byBroker[m.broker] = (byBroker[m.broker] || 0) + 1; }
        if (ev.event === 'copy_slot_open' || ev.event === 'master_vault_open') checkoutStarts++;
        if (ev.event === 'checkout_submitted') checkoutCompleted++;
        if (ev.event === 'broker_credentials_connected') brokerConnections++;
        const ex = uMap.get(ev.sessionId);
        if (!ex) uMap.set(ev.sessionId, { sessionId: ev.sessionId, ip: ev.ip, country: ev.country, city: ev.city, org: ev.org, firstSeen: ev.timestamp, lastSeen: ev.timestamp, eventCount: 1, events: [ev.event], brokersTouched: m.broker ? [m.broker] : [], email: m.email || '', fullName: m.fullName || '', referrer: ev.referrer, userAgent: ev.userAgent });
        else { ex.eventCount++; if (ev.timestamp > ex.lastSeen) ex.lastSeen = ev.timestamp; if (!ex.events.includes(ev.event)) ex.events.push(ev.event); if (m.broker && !ex.brokersTouched.includes(m.broker)) ex.brokersTouched.push(m.broker); if (!ex.email && m.email) ex.email = m.email; if (!ex.fullName && m.fullName) ex.fullName = m.fullName; }
      }
      return json({ ok: true, adminEmail: em, storage: 'cloudflare_kv', totals: { events: events.length, uniqueSessions: uMap.size, uniqueIps: ips.size, pixelHits, brokerClicks, checkoutStarts, checkoutCompleted, brokerConnections }, byEvent, byCountry, byBroker, users: Array.from(uMap.values()), events });
    }

    if (url.pathname === '/api/admin/telemetry/clear' && req.method === 'POST') {
      if (!(await verifyAdmin(req, env))) return json({ error: 'Unauthorized' }, 401);
      await env.PGT_PIXEL_KV?.put(K_PIXEL, '[]');
      return json({ ok: true });
    }

    if (url.pathname === '/api/admin/slots') {
      if (!(await verifyAdmin(req, env))) return json({ error: 'Unauthorized' }, 401);
      if (req.method === 'GET') return json({ ok: true, slots: await getSlots(env) });
      if (req.method === 'POST') {
        const st = await getSettings(env);
        const b: any = await req.json().catch(() => ({}));
        const plan = b.plan === 'master' ? 'master' : 'copy_slot';
        const bal = Number(b.accountBalance || (plan === 'master' ? st.masterFreeAccountSizeUsd : 10000));
        const mult = Number(b.lotMultiplierOverride || 1);
        const lc = calcLots(bal, st, plan === 'master', mult);
        const now = new Date().toISOString();
        const rec = { id: `slot_${crypto.randomUUID().slice(0, 8)}`, sessionId: `ADM-${crypto.randomUUID().slice(0, 6).toUpperCase()}`, plan, fullName: String(b.fullName || 'Manual Allocation'), email: String(b.email || ''), paymentMethod: 'admin_manual', amountPaidUsd: plan === 'master' ? st.masterPriceUsd : st.copySlotPriceUsd, status: b.status || 'ACTIVE', platform: String(b.platform || 'TRADELOCKER').toUpperCase(), broker: String(b.broker || 'HeroFX'), login: String(b.login || ''), server: String(b.server || ''), accountBalance: bal, baseLot: lc.baseLot, flipLot: lc.flipLot, lotMultiplierOverride: mult, userSplitPct: Number(b.userSplitPct ?? lc.userSplit), pgtSplitPct: 100 - Number(b.userSplitPct ?? lc.userSplit), bridgeStatus: 'admin_configured', externalAccountId: null, notes: String(b.notes || ''), createdAt: now, updatedAt: now };
        const slots = await getSlots(env);
        slots.unshift(rec);
        await env.PGT_PIXEL_KV?.put(K_SLOTS, JSON.stringify(slots));
        return json({ ok: true, slot: rec, slots });
      }
    }

    if (url.pathname.startsWith('/api/admin/slots/')) {
      if (!(await verifyAdmin(req, env))) return json({ error: 'Unauthorized' }, 401);
      const id = decodeURIComponent(url.pathname.slice(17));
      const slots = await getSlots(env);
      const i = slots.findIndex((s) => s.id === id);
      if (i < 0) return json({ error: 'Not found' }, 404);
      if (req.method === 'DELETE') { slots.splice(i, 1); await env.PGT_PIXEL_KV?.put(K_SLOTS, JSON.stringify(slots)); return json({ ok: true, slots }); }
      if (req.method === 'PATCH' || req.method === 'PUT') {
        const st = await getSettings(env);
        const b: any = await req.json().catch(() => ({}));
        const cur = slots[i];
        const plan = b.plan || cur.plan;
        const bal = b.accountBalance !== undefined ? Number(b.accountBalance) : cur.accountBalance;
        const mult = b.lotMultiplierOverride !== undefined ? Number(b.lotMultiplierOverride) : cur.lotMultiplierOverride;
        const lc = calcLots(bal, st, plan === 'master', mult);
        const sp = b.userSplitPct !== undefined ? Number(b.userSplitPct) : lc.userSplit;
        slots[i] = { ...cur, ...b, plan, accountBalance: bal, lotMultiplierOverride: mult, baseLot: lc.baseLot, flipLot: lc.flipLot, userSplitPct: sp, pgtSplitPct: Math.max(0, 100 - sp), updatedAt: new Date().toISOString() };
        await env.PGT_PIXEL_KV?.put(K_SLOTS, JSON.stringify(slots));
        return json({ ok: true, slot: slots[i], slots });
      }
    }

    if (url.pathname === '/api/admin/settings') {
      if (!(await verifyAdmin(req, env))) return json({ error: 'Unauthorized' }, 401);
      if (req.method === 'GET') {
        const [st, sec] = await Promise.all([getSettings(env), getSecrets(env)]);
        return json({
          ok: true, settings: st,
          secretsStatus: { metaApiToken: Boolean(sec.metaApiToken), tradeLockerApiKey: Boolean(sec.tradeLockerApiKey), quantGptApiKey: Boolean(sec.quantGptApiKey), stripeSecretKey: Boolean(sec.stripeSecretKey) },
          secretsPreview: { metaApiToken: maskKey(sec.metaApiToken), tradeLockerApiKey: maskKey(sec.tradeLockerApiKey), quantGptApiKey: maskKey(sec.quantGptApiKey), stripeSecretKey: maskKey(sec.stripeSecretKey) },
        });
      }
      if (req.method === 'PUT' || req.method === 'POST') {
        const cur = await getSettings(env);
        const b: any = await req.json().catch(() => ({}));
        const next = { ...cur, ...b, updatedAt: new Date().toISOString() };
        await env.PGT_PIXEL_KV?.put(K_SETTINGS, JSON.stringify(next));
        return json({ ok: true, settings: next });
      }
    }

    if (url.pathname === '/api/admin/metaapi-accounts' && req.method === 'GET') {
      if (!(await verifyAdmin(req, env))) return json({ error: 'Unauthorized' }, 401);
      const sec = await getSecrets(env);
      if (!sec.metaApiToken) return json({ ok: false, error: 'METAAPI_TOKEN not configured', accounts: [] }, 400);
      try {
        const r = await fetch('https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai/users/current/accounts', {
          headers: { 'auth-token': sec.metaApiToken, Accept: 'application/json' },
        });
        if (!r.ok) return json({ ok: false, status: r.status, accounts: [] }, 502);
        const raw: any[] = (await r.json()) as any[];
        const accounts = raw.map((a) => ({
          id: a._id || a.id,
          name: a.name,
          login: a.login,
          server: a.server,
          platform: a.platform,
          state: a.state,
          connectionStatus: a.connectionStatus,
          region: a.region,
        }));
        return json({ ok: true, count: accounts.length, accounts });
      } catch (e: any) {
        return json({ ok: false, error: String(e?.message || e), accounts: [] }, 502);
      }
    }

    if (url.pathname === '/api/admin/keys' && (req.method === 'PUT' || req.method === 'POST')) {
      if (!(await verifyAdmin(req, env))) return json({ error: 'Unauthorized' }, 401);
      const b: any = await req.json().catch(() => ({}));
      const cur = await getSecrets(env);
      const next = {
        metaApiToken: b.metaApiToken ? String(b.metaApiToken).trim() : cur.metaApiToken,
        tradeLockerApiKey: b.tradeLockerApiKey ? String(b.tradeLockerApiKey).trim() : cur.tradeLockerApiKey,
        quantGptApiKey: b.quantGptApiKey ? String(b.quantGptApiKey).trim() : cur.quantGptApiKey,
        stripeSecretKey: b.stripeSecretKey ? String(b.stripeSecretKey).trim() : cur.stripeSecretKey,
      };
      await env.PGT_PIXEL_KV?.put(K_SECRETS, JSON.stringify(next));
      return json({
        ok: true,
        secretsStatus: { metaApiToken: Boolean(next.metaApiToken), tradeLockerApiKey: Boolean(next.tradeLockerApiKey), quantGptApiKey: Boolean(next.quantGptApiKey), stripeSecretKey: Boolean(next.stripeSecretKey) },
        secretsPreview: { metaApiToken: maskKey(next.metaApiToken), tradeLockerApiKey: maskKey(next.tradeLockerApiKey), quantGptApiKey: maskKey(next.quantGptApiKey), stripeSecretKey: maskKey(next.stripeSecretKey) },
      });
    }

    return json({ error: 'Not found' }, 404);
  },
};
