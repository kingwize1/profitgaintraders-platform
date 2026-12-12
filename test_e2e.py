import urllib.request
import urllib.error
import json
import sys

BASE = "http://127.0.0.1:8787"

def req(method, path, body=None, headers=None):
    h = {"User-Agent": "PGT-E2E-Verifier/1.0"}
    if headers:
        h.update(headers)
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        h["Content-Type"] = "application/json"
    r = urllib.request.Request(BASE + path, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(r, timeout=10) as resp:
            raw = resp.read()
            ctype = resp.headers.get("Content-Type", "")
            return resp.status, ctype, raw
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get("Content-Type", ""), e.read()

def check(cond, msg):
    if not cond:
        print("FAIL:", msg)
        sys.exit(1)
    print("PASS:", msg)

# 1. Frontend HTML
st, ct, raw = req("GET", "/")
check(st == 200 and b"PGT Gargantuan" in raw, f"GET / -> {st} ({len(raw)} bytes)")

# 2. Health
st, ct, raw = req("GET", "/api/health")
h = json.loads(raw)
check(st == 200 and h["status"] == "ok" and h["integrations"]["pixelKvConfigured"], f"/api/health -> {h['algorithm']} kv={h['integrations']['pixelKvConfigured']}")

# 3. Live Performance + Zero brand leak
st, ct, raw = req("GET", "/api/live/performance")
perf = json.loads(raw)
low = raw.decode("utf-8").lower()
check(st == 200 and perf["algorithm"] == "PGT Gargantuan" and "invest_sniper" not in low and "is apex" not in low, f"/api/live/performance -> equity=${perf['summary']['currentEquity']:,.2f}, clean branding")

# 4. QuantGPT Brief
st, ct, raw = req("GET", "/api/quantgpt/brief")
br = json.loads(raw)
check(st == 200 and len(br["summary"]) > 50, f"/api/quantgpt/brief -> {br['briefWords']} words ({br['source']})")

# 5. Brokers exact URLs
st, ct, raw = req("GET", "/api/brokers")
bmap = {b["id"]: b["referralUrl"] for b in json.loads(raw)["brokers"]}
check(bmap["herofx"] == "https://herofx.co/?partner_code=7899489", "HeroFX ref URL exact")
check(bmap["fyntura"] == "https://cp.fyntura.com/register?franchiseLead=MjA2MjU=", "Fyntura FX ref URL exact")
check(bmap["gatesfx"] == "https://secure.gatesfx.com/links/go/3671", "GatesFX ref URL exact")

# 6. 1x1 Transparent Pixel -> KV
st, ct, raw = req("GET", "/pixel/e2e-visitor-01?p=/")
check(st == 200 and "image/gif" in ct and raw[:6] == b"GIF89a", f"GET /pixel/e2e-visitor-01 -> 200 GIF89a ({len(raw)} bytes)")

# 7. Track Event -> KV
st, ct, raw = req("POST", "/api/track", {"sessionId": "e2e-visitor-01", "event": "broker_link_click", "metadata": {"broker": "HeroFX", "platform": "TradeLocker"}})
check(st == 200 and json.loads(raw)["ok"], "POST /api/track -> recorded HeroFX broker click")

# 8. Checkout Session -> creates Copy Slot in KV
st, ct, raw = req("POST", "/api/checkout/session", {"plan": "copy_slot", "paymentMethod": "card", "fullName": "Jane Trader", "email": "jane@example.com", "acceptedDisclaimer": True})
chk = json.loads(raw)
check(st == 200 and chk["ok"] and chk["amountUsd"] == 1000, f"POST /api/checkout/session -> {chk['sessionId']} ($1,000)")

# 9. Connect Broker Credentials -> updates Copy Slot + computes scaled lots
st, ct, raw = req("POST", "/api/subscribers/connect", {"sessionId": chk["sessionId"], "platform": "MT5", "broker": "GatesFX", "login": "504821", "password": "secret", "server": "GatesFX-Live", "balance": 25000})
conn = json.loads(raw)
check(st == 200 and conn["ok"] and conn["lotScaling"]["baseLot"] == 2.5 and conn["lotScaling"]["userSplit"] == 80, f"POST /api/subscribers/connect -> baseLot={conn['lotScaling']['baseLot']}, split={conn['lotScaling']['userSplit']}/{conn['lotScaling']['pgtSplit']}")

# 10. Admin Auth (both authorized emails + rejection on invalid)
st_bad, _, _ = req("POST", "/api/admin/login", {"email": "kingwizemusic@gmail.com", "password": "WRONG"})
check(st_bad == 401, "Admin rejects wrong password (401)")
st_bad2, _, _ = req("POST", "/api/admin/login", {"email": "hacker@evil.com", "password": "PGT4L$"})
check(st_bad2 == 401, "Admin rejects unauthorized email (401)")

st1, _, raw1 = req("POST", "/api/admin/login", {"email": "kingwizemusic@gmail.com", "password": "PGT4L$"})
tok1 = json.loads(raw1).get("token")
check(st1 == 200 and bool(tok1), "Admin login kingwizemusic@gmail.com -> 200 OK")

st2, _, raw2 = req("POST", "/api/admin/login", {"email": "diamontayd@gmail.com", "password": "PGT4L$"})
tok2 = json.loads(raw2).get("token")
check(st2 == 200 and bool(tok2), "Admin login diamontayd@gmail.com -> 200 OK")

# 11. Admin Telemetry (verifies pixel + track + checkout + connect all landed in KV!)
st, _, raw = req("GET", "/api/admin/telemetry", headers={"X-Admin-Token": tok1})
tel = json.loads(raw)
check(st == 200 and tel["totals"]["events"] >= 4 and tel["totals"]["pixelHits"] >= 1 and tel["byBroker"].get("HeroFX", 0) >= 1, f"GET /api/admin/telemetry -> {tel['totals']['events']} events, {len(tel['users'])} tracked users, HeroFX clicks={tel['byBroker'].get('HeroFX')}")

# 12. Admin Copy Slots Manager CRUD
st, _, raw = req("GET", "/api/admin/slots", headers={"X-Admin-Token": tok1})
slots = json.loads(raw)["slots"]
check(st == 200 and len(slots) == 1 and slots[0]["login"] == "504821", f"GET /api/admin/slots -> 1 active slot ({slots[0]['fullName']})")

st, _, raw = req("PATCH", f"/api/admin/slots/{slots[0]['id']}", {"accountBalance": 150000, "status": "PAUSED"}, headers={"X-Admin-Token": tok1})
upd = json.loads(raw)["slot"]
check(st == 200 and upd["baseLot"] == 15.0 and upd["userSplitPct"] == 90 and upd["status"] == "PAUSED", f"PATCH /api/admin/slots -> auto-recalculated baseLot={upd['baseLot']}, split={upd['userSplitPct']}/10, status=PAUSED")

# 13. Admin Master Settings Save + Verify
st, _, raw = req("PUT", "/api/admin/settings", {"trailMultiplier": 0.22, "maxSpreadPoints": 25}, headers={"X-Admin-Token": tok2})
st_get, _, raw_get = req("GET", "/api/admin/settings", headers={"X-Admin-Token": tok2})
s_obj = json.loads(raw_get)["settings"]
check(st == 200 and s_obj["trailMultiplier"] == 0.22 and s_obj["maxSpreadPoints"] == 25, "PUT/GET /api/admin/settings -> live KV persistence verified")

print("\nALL 13 END-TO-END VERIFICATION CHECKS PASSED 100%!")
