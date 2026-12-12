export interface BrokerConfig {
  id: 'fyntura' | 'gatesfx' | 'herofx';
  platform: 'MT4' | 'MT5' | 'TradeLocker';
  name: string;
  referralUrl: string;
  apiBridge: string;
  accountType: string;
  recommendedLeverage: string;
  instrument: string;
  setupSteps: string[];
  badge: string;
}

export const PREFERRED_BROKERS: BrokerConfig[] = [
  {
    id: 'fyntura',
    platform: 'MT4',
    name: 'Fyntura FX',
    referralUrl: 'https://cp.fyntura.com/register?franchiseLead=MjA2MjU=',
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
    referralUrl: 'https://secure.gatesfx.com/links/go/3671',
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
    referralUrl: 'https://herofx.co/?partner_code=7899489',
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

export interface SplitTier {
  id: 'tier-1' | 'tier-2' | 'tier-3';
  name: string;
  rangeLabel: string;
  minBalance: number;
  maxBalance: number;
  userSplit: number;
  pgtSplit: number;
  slotPrice: number;
  preferredBrokerRequired: boolean;
  summary: string;
  highlights: string[];
}

export const COPY_SLOT_TIERS: SplitTier[] = [
  {
    id: 'tier-1',
    name: 'Standard Copy Slot',
    rangeLabel: '$1,000 – $10,000',
    minBalance: 1000,
    maxBalance: 10000,
    userSplit: 70,
    pgtSplit: 30,
    slotPrice: 1000,
    preferredBrokerRequired: false,
    summary: 'Entry allocation for MT4, MT5, or TradeLocker accounts with full automated proportional lot scaling.',
    highlights: [
      '70% User / 30% ProfitGainTraders performance split',
      'Auto-adjusted lot sizing synced live via API',
      'Supports Fyntura FX (MT4), GatesFX (MT5), or HeroFX (TradeLocker)',
      'Zero overnight swap exposure (02:00–23:00 server window)',
    ],
  },
  {
    id: 'tier-2',
    name: 'Preferred Pro Slot',
    rangeLabel: '$10,001 – $100,000',
    minBalance: 10001,
    maxBalance: 100000,
    userSplit: 80,
    pgtSplit: 20,
    slotPrice: 1000,
    preferredBrokerRequired: true,
    summary: 'Enhanced performance split for funded preferred-broker accounts running full hedged CloseBy execution.',
    highlights: [
      '80% User / 20% ProfitGainTraders performance split',
      'Hosted on preferred broker (Fyntura FX, GatesFX, or HeroFX)',
      'Real-time balance-weighted lot scaling from active master feed',
      'Dedicated CopyFactory / TradeLocker API routing',
    ],
  },
  {
    id: 'tier-3',
    name: 'Institutional Scale Slot',
    rangeLabel: '$100,001 – $1,000,000',
    minBalance: 100001,
    maxBalance: 1000000,
    userSplit: 90,
    pgtSplit: 10,
    slotPrice: 1000,
    preferredBrokerRequired: true,
    summary: 'High-capital preferred-broker execution keeping 90% of trading performance with dynamic risk scaling.',
    highlights: [
      '90% User / 10% ProfitGainTraders performance split',
      'Preferred broker priority execution & low-latency bridge',
      'Dynamic lot ceiling matched to broker max single-ticket volume',
      'Direct API equity telemetry & High-Water Mark billing',
    ],
  },
];

export interface LotScaleResult {
  balance: number;
  baseLot: number;
  flipLot: number;
  masterRatioPct: number;
  tierName: string;
  userSplit: number;
  pgtSplit: number;
  preferredRequired: boolean;
}

export function computeScaledLots(
  balance: number,
  masterBaseLot = 50.0,
  isMasterClone = false
): LotScaleResult {
  const safeBal = Math.max(1000, Number.isFinite(balance) ? balance : 1000);
  // Exact PGT Gargantuan dynamic formula: 0.01 lot per $100 (Balance / 10,000), capped at 50.00 base / 100.00 flip
  const rawBase = Math.round((safeBal / 10000) * 100) / 100;
  const baseLot = Math.min(masterBaseLot, Math.max(0.01, rawBase));
  const flipLot = Math.min(masterBaseLot * 2, Math.round(baseLot * 2 * 100) / 100);
  const masterRatioPct = Math.round((baseLot / masterBaseLot) * 10000) / 100;

  if (isMasterClone) {
    return {
      balance: safeBal,
      baseLot,
      flipLot,
      masterRatioPct,
      tierName: 'Master Clone Vault ($1M TradeLocker)',
      userSplit: 100,
      pgtSplit: 0,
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
      userSplit: 70,
      pgtSplit: 30,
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
      userSplit: 80,
      pgtSplit: 20,
      preferredRequired: true,
    };
  }
  return {
    balance: safeBal,
    baseLot,
    flipLot,
    masterRatioPct,
    tierName: 'Institutional Scale Slot',
    userSplit: 90,
    pgtSplit: 10,
    preferredRequired: true,
  };
}
