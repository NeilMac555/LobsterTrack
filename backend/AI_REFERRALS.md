# SteamWatch referral report

In the production backend console run `python -m app.ai_report 28` for the last 28 UTC calendar days including today. This reads daily totals and Stripe Checkout sessions. No customer list is printed.

Visits are recognised referrals or matching utm_source tags from ChatGPT, Claude, Gemini, Perplexity, Copilot and Grok. Generic Google and direct visits are excluded. The browser keeps only source, landing category and entry time in session storage for up to 30 minutes of attribution in the same tab. Demo opens count once per entry. Do Not Track and Global Privacy Control opt out.

Checkout counts reflect created subscription sessions. Paid counts are completed positive-amount paid checkouts, excluding renewals. Refunds are not subtracted. Stripe metadata keys ai_source and ai_landing coexist with affiliate. Counts use each stage’s date and can cross midnight. These are directional totals, not unique visitors or verified acquisitions. Missing referrers, blocked storage and cross-device visits can undercount. Tags and browser events can be spoofed. No historical backfill.

For the comparison, check Search Console clicks and impressions separately for /closing-lines, /dropping-odds, /steam-results and /tools/match-predictor for equal 28-day periods. Do not equate Google clicks with AI referrals.
