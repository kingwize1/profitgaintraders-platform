// First-party pixel & interaction tracker for profitgaintraders.com
// Routes all tracked visitor activity straight to the Admin Dashboard (/admin) via Cloudflare KV.

const SESSION_KEY = 'pgt_sid_v1';

export function getSessionId(): string {
  try {
    let sid = localStorage.getItem(SESSION_KEY);
    if (!sid) {
      sid = `pgt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(SESSION_KEY, sid);
    }
    return sid;
  } catch {
    return `pgt_${Date.now().toString(36)}`;
  }
}

function getUtmParams(): Record<string, string> {
  const params = new URLSearchParams(window.location.search);
  const utm: Record<string, string> = {};
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'ref']) {
    const v = params.get(k);
    if (v) utm[k] = v;
  }
  return utm;
}

export function trackEvent(
  event: string,
  metadata: Record<string, string | number | boolean | null | undefined> = {}
): void {
  if (typeof window === 'undefined') return;
  // Do not self-track admin dashboard browsing
  if (window.location.pathname.startsWith('/admin')) return;

  const payload = {
    sessionId: getSessionId(),
    event,
    path: window.location.pathname + window.location.hash,
    referrer: document.referrer || '',
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    utm: getUtmParams(),
    metadata,
    clientTimestamp: new Date().toISOString(),
  };

  try {
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    if (navigator.sendBeacon) {
      navigator.sendBeacon('/api/track', blob);
      return;
    }
  } catch {
    // fallback to fetch
  }

  fetch('/api/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    keepalive: true,
  }).catch(() => {});
}

export function fireTrackingPixel(): void {
  if (typeof window === 'undefined') return;
  if (window.location.pathname.startsWith('/admin')) return;

  const sid = getSessionId();
  const img = new Image(1, 1);
  img.src = `/pixel/${encodeURIComponent(sid)}?p=${encodeURIComponent(window.location.pathname)}&t=${Date.now()}`;
}

export function initScrollTracker(): () => void {
  if (typeof window === 'undefined' || window.location.pathname.startsWith('/admin')) {
    return () => {};
  }
  const fired = new Set<number>();
  const onScroll = () => {
    const docH = document.documentElement.scrollHeight - window.innerHeight;
    if (docH <= 0) return;
    const pct = Math.round((window.scrollY / docH) * 100);
    for (const mark of [25, 50, 75, 100]) {
      if (pct >= mark && !fired.has(mark)) {
        fired.add(mark);
        trackEvent(`scroll_${mark}`, { depthPct: mark });
      }
    }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  return () => window.removeEventListener('scroll', onScroll);
}
