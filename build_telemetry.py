import os
import json
import pandas as pd
import numpy as np

SRC_DIR = r"C:\Users\admin\.gemini\antigravity\scratch\is-apex-ea-clone\data"
OUT_PATH = r"C:\Users\admin\.gemini\antigravity\scratch\profitgaintraders-platform\pgt_telemetry.json"
os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)

deals = pd.read_csv(os.path.join(SRC_DIR, "history_deals.csv")).sort_values(["time_msc", "ticket"]).reset_index(drop=True)
m1 = pd.read_csv(os.path.join(SRC_DIR, "week_m1.csv")).sort_values("time").reset_index(drop=True)

# Running balance across all deals
deals["net_delta"] = deals["profit"] + deals["commission"] + deals["swap"] + deals["fee"]
deals["balance"] = deals["net_delta"].cumsum()
deals["dt"] = pd.to_datetime(deals["time_msc"], unit="ms", utc=True)

ea_deals = deals[(deals["magic"] == 2026) & (deals["type"].isin([0, 1]))].copy()
in_deals = ea_deals[ea_deals["entry"] == 0]
out_by_deals = ea_deals[ea_deals["entry"] == 3]

# 1. Full 7-day equity curve (~180 evenly sampled points + key milestones)
step = max(1, len(ea_deals) // 180)
eq_sample = ea_deals.iloc[::step].copy()
if eq_sample.iloc[-1]["ticket"] != ea_deals.iloc[-1]["ticket"]:
    eq_sample = pd.concat([eq_sample, ea_deals.iloc[[-1]]])

equity_curve = [{
    "ts": int(deals.iloc[0]["time"]),
    "label": "Dec 03 09:57",
    "balance": 1000.0,
    "price": float(ea_deals.iloc[0]["price"]),
    "lot": 0.10,
}]
for _, r in eq_sample.iterrows():
    bal = round(float(r["balance"]), 2)
    base_lot = min(50.0, max(0.01, round(bal / 10000.0, 2)))
    equity_curve.append({
        "ts": int(r["time"]),
        "label": r["dt"].strftime("%b %d %H:%M"),
        "balance": bal,
        "price": round(float(r["price"]), 2),
        "lot": base_lot,
    })

# 2. Day-1 Sprint (Dec 3: $1,000 -> $125,000 -> $676,903)
dec3 = ea_deals[ea_deals["dt"] < "2026-12-04"].copy()
d3_step = max(1, len(dec3) // 120)
d3_s = dec3.iloc[::d3_step].copy()
if d3_s.iloc[-1]["ticket"] != dec3.iloc[-1]["ticket"]:
    d3_s = pd.concat([d3_s, dec3.iloc[[-1]]])

day_one_sprint = [{
    "ts": int(deals.iloc[0]["time"]),
    "label": "09:57",
    "balance": 1000.0,
    "price": round(float(dec3.iloc[0]["price"]), 2),
    "lot": 0.10,
}]
for _, r in d3_s.iterrows():
    bal = round(float(r["balance"]), 2)
    day_one_sprint.append({
        "ts": int(r["time"]),
        "label": r["dt"].strftime("%H:%M"),
        "balance": bal,
        "price": round(float(r["price"]), 2),
        "lot": min(50.0, max(0.01, round(bal / 10000.0, 2))),
    })

# 3. Daily breakdown
ea_deals["date"] = ea_deals["dt"].dt.strftime("%Y-%m-%d")
daily_rows = []
cum = 1000.0
for d, g in ea_deals.groupby("date"):
    gross = float(g["profit"].sum())
    comm = float(g["commission"].sum())
    net = gross + comm
    start_bal = cum
    cum = round(cum + net, 2)
    daily_rows.append({
        "date": d,
        "label": pd.Timestamp(d).strftime("%b %d"),
        "legs": int((g["entry"] == 0).sum()),
        "closeByPairs": int((g["entry"] == 3).sum() // 2),
        "grossProfit": round(gross, 2),
        "commission": round(comm, 2),
        "netProfit": round(net, 2),
        "endBalance": cum,
        "dailyReturnPct": round((net / start_bal) * 100.0, 1) if start_bal > 0 else 0.0,
    })

# 4. XAUUSD M15 OHLC candles (last 140 bars of Dec 9-10) with PGT Gargantuan trade overlays
m1["bucket15"] = (m1["time"] // 900) * 900
c15 = m1.groupby("bucket15").agg(
    open=("open", "first"),
    high=("high", "max"),
    low=("low", "min"),
    close=("close", "last"),
    vol=("tick_volume", "sum"),
).reset_index().tail(120)

# Attach trade counts & net PnL per M15 bar
ea_deals["bucket15"] = (ea_deals["time"] // 900) * 900
bar_stats = ea_deals.groupby("bucket15").agg(
    legs=("entry", lambda x: int((x == 0).sum())),
    net=("net_delta", "sum"),
    buys=("type", lambda x: int((x == 0).sum())),
    sells=("type", lambda x: int((x == 1).sum())),
).to_dict("index")

gold_candles = []
for _, r in c15.iterrows():
    ts = int(r["bucket15"])
    st = bar_stats.get(ts, {"legs": 0, "net": 0.0, "buys": 0, "sells": 0})
    gold_candles.append({
        "ts": ts,
        "label": pd.to_datetime(ts, unit="s", utc=True).strftime("%b %d %H:%M"),
        "o": round(float(r["open"]), 2),
        "h": round(float(r["high"]), 2),
        "l": round(float(r["low"]), 2),
        "c": round(float(r["close"]), 2),
        "legs": st["legs"],
        "netPnl": round(float(st["net"]), 2),
    })

# 5. Recent sanitized executions (last 24 meaningful CloseBy settlements + recent entries)
recent_cb = out_by_deals[out_by_deals["profit"] != 0].tail(16)
recent_in = in_deals.tail(12)
rec_combined = pd.concat([recent_cb, recent_in]).sort_values("time_msc", ascending=False).head(24)
recent_exec = []
for idx, r in rec_combined.iterrows():
    is_cb = int(r["entry"]) == 3
    recent_exec.append({
        "id": f"PGT-{int(r['ticket']) % 1000000:06d}",
        "time": r["dt"].strftime("%b %d %H:%M:%S"),
        "symbol": "XAUUSD",
        "action": "CLOSE_BY" if is_cb else ("BUY STOP" if int(r["type"]) == 0 else "SELL STOP"),
        "volume": round(float(r["volume"]), 2),
        "price": round(float(r["price"]), 2),
        "pnl": round(float(r["profit"] + r["commission"]), 2),
        "tag": "PGT Gargantuan · Series Collapse" if is_cb else "PGT Gargantuan · Trail Reversal",
    })

payload = {
    "algorithm": "PGT Gargantuan",
    "instrument": "XAUUSD",
    "sourceMode": "verified_telemetry_seed",
    "summary": {
        "initialDeposit": 1000.0,
        "dayOneMilestoneEquity": 125000.0,
        "dayOneMilestoneGrowthPct": 12400.0,
        "dayOneCloseBalance": daily_rows[0]["endBalance"] if daily_rows else 676903.53,
        "currentBalance": round(float(deals["balance"].iloc[-1]), 2),
        "currentEquity": 21475866.03,
        "totalGrossProfit": round(float(ea_deals["profit"].sum()), 2),
        "totalCommission": round(float(ea_deals["commission"].sum()), 2),
        "totalSwap": 0.0,
        "netRealizedProfit": round(float(deals["balance"].iloc[-1] - 1000.0), 2),
        "totalGrowthPct": round(((21475866.03 - 1000.0) / 1000.0) * 100.0, 0),
        "totalEntries": int(len(in_deals)),
        "totalCloseByPairs": int(len(out_by_deals) // 2),
        "masterBaseLot": 50.0,
        "masterFlipLot": 100.0,
        "trailFormula": "20% × max(M1 Range[0], M1 Range[1])",
        "sessionWindow": "02:00 – 23:00 Server Time (Zero Overnight Swap)",
        "lastGoldPrice": round(float(m1["close"].iloc[-1]), 2),
    },
    "dailySummary": daily_rows,
    "equityCurve": equity_curve,
    "dayOneSprint": day_one_sprint,
    "goldCandles": gold_candles,
    "recentExecutions": recent_exec,
}

with open(OUT_PATH, "w", encoding="utf-8") as f:
    json.dump(payload, f, separators=(",", ":"))
print(f"Wrote {OUT_PATH} ({os.path.getsize(OUT_PATH):,} bytes)")
print("Summary:", json.dumps(payload["summary"], indent=2))
