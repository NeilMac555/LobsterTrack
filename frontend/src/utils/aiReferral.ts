// Keep only the recognised source and a public page category in this tab.
const sources: Record<string, string> = {
  'chatgpt.com': 'chatgpt', 'chat.openai.com': 'chatgpt', 'claude.ai': 'claude',
  'perplexity.ai': 'perplexity', 'gemini.google.com': 'gemini',
  'copilot.microsoft.com': 'copilot', 'grok.com': 'grok',
};
const pages = ['closing-lines','dropping-odds','steam-results','football-odds-alerts',
  'compare/pinnacle-odds-dropper','pro','pro/demo','tools/match-predictor','about'];
const key = 'sw_ai_entry';
const ttl = 30 * 60 * 1000;

export function aiEntry() {
  try {
    const entry = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (entry && Object.values(sources).includes(entry.source) && [...pages, 'home', 'blog', 'other'].includes(entry.landing) && Date.now() - entry.at < ttl)
      return { source: entry.source as string, landing: entry.landing as string };
  } catch { /* Storage may be disabled. */ }
}

export function recordAI(stage: 'visit' | 'demo') {
  try {
    if (navigator.doNotTrack === '1' || (navigator as Navigator & {globalPrivacyControl?: boolean}).globalPrivacyControl) return;
    if (stage === 'visit') {
      const host = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : '';
      const tag = new URLSearchParams(location.search).get('utm_source')?.toLowerCase() || '';
      const source = Object.hasOwn(sources, host) ? sources[host] :
        Object.hasOwn(sources, tag) ? sources[tag] : Object.values(sources).find(v => v === tag);
      if (host && host !== location.hostname.replace(/^www\./, '') && !source) sessionStorage.removeItem(key);
      if (!source || aiEntry()?.source === source) return;
      const path = location.pathname.slice(1).replace(/\/$/, '');
      const landing = !path ? 'home' : pages.includes(path) ? path : path.split('/')[0] === 'blog' ? 'blog' : 'other';
      sessionStorage.setItem(key, JSON.stringify({source, landing, at: Date.now()}));
      sessionStorage.removeItem(key + '_demo');
    }
    const entry = aiEntry();
    if (!entry || (stage === 'demo' && sessionStorage.getItem(key + '_demo'))) return;
    if (stage === 'demo') sessionStorage.setItem(key + '_demo', '1');
    void fetch('/api/ai-referral', {method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({...entry, stage}), credentials:'omit', referrerPolicy:'no-referrer', keepalive:true}).catch(() => {});
  } catch { /* Measurement must never block the page. */ }
}
