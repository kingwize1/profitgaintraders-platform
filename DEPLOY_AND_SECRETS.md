# ProfitGainTraders (`profitgaintraders.com`) — Deployment & API Keys Guide

## 1. Deploy / Redeploy to Cloudflare Workers
```powershell
cd C:\Users\admin\.gemini\antigravity\scratch\profitgaintraders-platform
npm.cmd run build
npx.cmd wrangler deploy
```
This builds the Spatial OS frontend (`dist/`), bundles the Cloudflare Worker (`src/worker/index.ts`), binds Cloudflare KV (`PGT_PIXEL_KV` = `363bcc28ff824b3b91958a7850a24d5b`), and routes `https://profitgaintraders.com/*` and `https://www.profitgaintraders.com/*` straight to Cloudflare's global edge.

## 2. Wire Your Production API Keys (Cloudflare Secrets — Server-Side Only)
Never expose API keys in frontend code. Run these commands once to bind your live keys into the Cloudflare Worker:

```powershell
# MetaApi.cloud (MT4 Fyntura FX + MT5 GatesFX + Live Master Feed)
npx.cmd wrangler secret put METAAPI_TOKEN
npx.cmd wrangler secret put METAAPI_MASTER_ACCOUNT_ID
npx.cmd wrangler secret put METAAPI_COPYFACTORY_STRATEGY_ID

# TradeLocker Public API (HeroFX + $1M Master TradeLocker Account)
npx.cmd wrangler secret put TRADELOCKER_API_KEY

# QuantGPT MCP API (Live "Brief Me" Macro & Gold Intelligence Rail)
npx.cmd wrangler secret put QUANTGPT_API_KEY

# Optional Payment Processor (Stripe Checkout / Merchant Secret)
npx.cmd wrangler secret put STRIPE_SECRET_KEY
```

*(Non-secret settings — Master Lot Sizes, PGT Gargantuan Trail Parameters, Copy Slot Splits, $150K Master Vault 10% Loss Rule, Broker Referral Links, MetaApi Region, and TradeLocker Live/Demo Toggle — can all be updated live anytime inside `https://profitgaintraders.com/admin` → **Master Account & Algorithm Settings**.)*

## 3. Admin Command Center (`/admin`)
- **URL:** `https://profitgaintraders.com/admin`
- **Authorized Emails:** `kingwizemusic@gmail.com`, `diamontayd@gmail.com`
- **Password:** `PGT4L$` *(override anytime with `npx.cmd wrangler secret put ADMIN_PASSWORD`)*
- **Tracking Pixel Endpoints (routed directly to Admin Dashboard via Cloudflare KV — no Discord):**
  - `https://profitgaintraders.com/pixel/<campaign-or-session-id>` (returns `1×1` transparent GIF)
  - `https://profitgaintraders.com/api/track` (`POST` event beacon for scroll depth, chart views, broker clicks, checkout & vault connections)
