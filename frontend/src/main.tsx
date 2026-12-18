import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { captureAffiliateRef } from './utils/affiliate'

import { recordAI } from './utils/aiReferral'

captureAffiliateRef()
recordAI('visit')

// Prerendered head tags (title, description, canonical, OG...) exist so
// crawlers that don't run JS get the right metadata. The app re-declares
// them through Helmet, which on React 19 hoists natively and does not
// dedupe, so drop the static copies first: one of each, before and after.
const clearPrerenderHead = () => document.querySelectorAll('head [data-prerender]').forEach((el) => el.remove());
if (document.getElementById('match-page-summary')) {
  // Match routes are lazy-loaded. Retain their server metadata until Helmet
  // has actually supplied a replacement, rather than leaving a canonical/title
  // gap while the route chunk loads. The observer runs before the next paint.
  const handover = new MutationObserver(() => {
    if (document.querySelector('head link[rel="canonical"]:not([data-prerender])')) {
      clearPrerenderHead();
      handover.disconnect();
    }
  });
  handover.observe(document.head, { childList: true, subtree: true });
} else {
  clearPrerenderHead();
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
