"""
Best-price lookup across all bookmakers for a single match.

When a syndicate alert fires (Pinnacle has just moved 3+pp on an
outcome), we want to tell users 'here's where you can still get
the OLD price'. The Odds API exposes per-bookmaker odds in the
same /sports/{sport}/odds endpoint we already use — we just have
to ask for multiple regions and skip the bookmakers filter.

This module is intentionally minimal: one async function, called
once per alert. Quota cost is roughly 2 units per call (eu + uk
regions × one market). Alerts are rare, so quota is negligible.
"""

from __future__ import annotations

import structlog
import math
from datetime import datetime, timezone
from typing import Literal, Optional

import httpx

from app.config import get_settings

logger = structlog.get_logger()
settings = get_settings()

# Map our internal market → the Odds API market keys we need to request.
# For totals + spreads we ALSO request the 'alternate_*' variant so that
# every line a book quotes is returned, not just their main line. Without
# this we miss obvious better prices when other books happen to lead with
# a different headline line (e.g. Pinnacle +1 vs William Hill +1.25).
_MARKET_KEYS = {
    "1x2":     ["h2h"],
    "totals":  ["totals", "alternate_totals"],
    "spreads": ["spreads", "alternate_spreads"],
}

# UK-licensed books we trust on alerts. Anything not in this set is dropped
# from the best-price comparison — protects subscribers from being told to
# bet at books that don't accept their action (EU / US-facing) or that
# Neil doesn't want associated with the alerts (Casumo / Grosvenor / 1xBet).
#
# Keys are The Odds API's bookmaker `key` values, not display titles —
# they don't change when the marketing name does. Pull /api/admin/list-
# bookmakers if you ever need to add/remove a book.
ALLOWED_BOOKMAKER_KEYS: set[str] = {
    "betano_uk",         # Betano UK
    "betvictor",          # Bet Victor
    "betfair_ex_uk",      # Betfair Exchange (UK)
    "betfair_sb_uk",      # Betfair Sportsbook
    "betfred_uk",         # Betfred
    "betway",             # Betway
    "boylesports",        # BoyleSports
    "coral",              # Coral
    "ladbrokes_uk",       # Ladbrokes
    "leovegas",           # LeoVegas (UK)
    "livescorebet",       # LiveScore Bet
    "matchbook",          # Matchbook
    "paddypower",         # Paddy Power
    "skybet",             # Sky Bet
    "smarkets",           # Smarkets
    "sport888",           # 888sport
    "unibet_uk",          # Unibet (UK)
    "virginbet",          # Virgin Bet
    "williamhill",        # William Hill
}

# How an alert's outcome string maps onto the Odds API's outcome 'name'.
# The Odds API returns 'name' as the team name for h2h-home/away, the
# string 'Draw' for the draw, 'Over' / 'Under' for totals, and the team
# name for spreads (with the line in 'point').


def _matches_outcome(
    api_outcome: dict,
    market: str,
    our_outcome: str,           # 'home' / 'draw' / 'away' / 'over' / 'under' / 'home_spread' / 'away_spread'
    home_team: str,
    away_team: str,
    line: Optional[float] = None,
) -> bool:
    """Return True if this Odds-API outcome row corresponds to the alerted side."""
    api_name = (api_outcome.get("name") or "").strip()

    if market == "1x2":
        if our_outcome == "home":
            return api_name == home_team
        if our_outcome == "away":
            return api_name == away_team
        if our_outcome == "draw":
            return api_name.lower() == "draw"
        return False

    if market == "totals":
        # Totals also need the line to match — different bookmakers offer
        # different lines (2.5, 2.75 etc) and we should only compare like
        # for like.
        api_point = api_outcome.get("point")
        if line is None or api_point is None:
            return False
        if line is not None and api_point is not None:
            try:
                if abs(float(api_point) - float(line)) > 0.01:
                    return False
            except (TypeError, ValueError):
                return False
        if our_outcome == "over":
            return api_name.lower() == "over"
        if our_outcome == "under":
            return api_name.lower() == "under"
        return False

    if market == "spreads":
        # Asian Handicap — match by team AND line.
        api_point = api_outcome.get("point")
        if line is None or api_point is None:
            return False
        if line is not None and api_point is not None:
            try:
                # For away_spread the API line is negative of home, so flip
                # if we're checking the away side.
                expected = line if our_outcome == "home_spread" else -line
                if abs(float(api_point) - float(expected)) > 0.01:
                    return False
            except (TypeError, ValueError):
                return False
        team = home_team if our_outcome == "home_spread" else away_team
        return api_name == team

    return False


async def find_best_alternative_price(
    sport_key: str,
    event_id: str,
    market: Literal["1x2", "totals", "spreads"],
    outcome: str,
    home_team: str,
    away_team: str,
    line: Optional[float] = None,
    pinnacle_price: Optional[float] = None,
) -> Optional[dict]:
    """
    Hit The Odds API for a single match across multiple regions and find
    the highest available odds for the alerted outcome.

    Returns:
      { "price": 2.62, "bookmaker": "William Hill", "all": [{book, price}, ...] }
      or None if anything goes wrong / no alternative found.

    Always best-effort. Failure is logged but never raised — the alert
    must still go out without best-price info if this fails.
    """
    if not settings.odds_api_key:
        return None

    api_markets = _MARKET_KEYS.get(market)
    if not api_markets:
        return None

    url = f"{settings.odds_api_base_url}/sports/{sport_key}/odds"
    params = {
        "apiKey": settings.odds_api_key,
        "regions": "eu,uk",          # cover Pinnacle EU + the major UK books
        "markets": ",".join(api_markets),  # h2h | totals,alternate_totals | spreads,alternate_spreads
        "eventIds": event_id,
        "oddsFormat": "decimal",
    }

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
            events = resp.json()
    except Exception as e:
        logger.warning("best_price_lookup: API call failed", error=str(e))
        return None

    if not events:
        return None

    event = events[0]
    bookmakers = event.get("bookmakers") or []

    api_markets_set = set(api_markets)
    candidates: list[dict] = []
    captured = datetime.now(timezone.utc)
    for bm in bookmakers:
        bm_key = bm.get("key")
        if bm_key not in ALLOWED_BOOKMAKER_KEYS:
            # Skip anything not on the UK allowlist (Casumo, Grosvenor, 1xBet,
            # all EU books, all US-facing books).
            continue
        title = bm.get("title") or bm_key or "?"
        for mkt in (bm.get("markets") or []):
            # Accept any of the requested market keys — for spreads/totals
            # we ask for both main and alternate variants and either may
            # carry the line we care about.
            if mkt.get("key") not in api_markets_set:
                continue
            # Reject missing/stale timestamps: a cached quote is not a live offer.
            updated = mkt.get("last_update") or bm.get("last_update")
            try:
                quote_time = datetime.fromisoformat(updated.replace("Z", "+00:00"))
                if quote_time.tzinfo is None:
                    continue
                if not -60 <= (captured - quote_time).total_seconds() <= 600:
                    continue
            except (TypeError, ValueError, AttributeError):
                continue
            for o in (mkt.get("outcomes") or []):
                if not _matches_outcome(o, market, outcome, home_team, away_team, line):
                    continue
                price = o.get("price")
                if price is None:
                    continue
                try:
                    price = float(price)
                    if not math.isfinite(price) or price <= 1:
                        continue
                    candidates.append({"price": price, "book": title, "key": bm_key,
                                       "updated_at": quote_time.isoformat()})
                except (TypeError, ValueError):
                    continue

    if not candidates:
        # Useful breadcrumb when an alert ships without a 💰 line — usually
        # means no UK book on the allowlist offered the alerted line/outcome.
        logger.info(
            "best_price_lookup: no matching candidates",
            sport_key=sport_key,
            market=market,
            outcome=outcome,
            line=line,
            bookmakers_seen=len(bookmakers),
        )
        return None

    # Sort high-to-low so [0] is the best price.
    candidates.sort(key=lambda t: t["price"], reverse=True)
    best = candidates[0]
    best_price, best_book = best["price"], best["book"]

    # Skip if the best price isn't actually better than Pinnacle's current
    # price — telling users 'best price: 2.45 @ Pinnacle' when Pinnacle is
    # exactly what just moved adds no value.
    if pinnacle_price is not None and best_price <= float(pinnacle_price) + 1e-6:
        return None

    return {
        "price": best_price,
        "bookmaker": best_book,
        "bookmaker_key": best["key"],
        "quote_updated_at": best["updated_at"],
        "captured_at": captured.isoformat(),
        "all": candidates,
    }
