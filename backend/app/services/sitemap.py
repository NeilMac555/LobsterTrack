"""
Dynamic XML sitemaps (2026-09-29).

  /sitemap.xml            sitemap index -> the two below
  /sitemap-pages.xml      static routes + blog posts, <lastmod> = build time
                          (static/build-info.json, written by the prerender;
                          content can only change with a deploy)
  /sitemap-matches.xml    match pages: current season (July 1 rollover) plus
                          upcoming fixtures, only matches that have odds
                          snapshots (a match with none is served noindex),
                          <lastmod> = the match's latest odds snapshot.
                          Past 5,000 URLs the set is split into
                          /sitemap-matches-1.xml, -2.xml ... and the index
                          lists each part.

Only pages that are indexable and self-canonical are listed: public routes
from routes.json (the single route source), static-only pages,
server-rendered pages (lastmod = now, they track the feed), and blog
posts that were actually prerendered. Redirect and internal routes never
appear. No <changefreq>/<priority>: Google ignores both.

Generated on request and cached in-process for CACHE_TTL_SECONDS, so it
tracks the odds feed rather than a build.
"""
from __future__ import annotations

import json
import os
import time
from datetime import datetime, timezone
from typing import Optional
from xml.sax.saxutils import escape

from sqlalchemy import case, func
from sqlalchemy.orm import Session

from app.models import Match, OddsSnapshot

DOMAIN = "https://www.steamwatch.io"
CACHE_TTL_SECONDS = 15 * 60
MAX_URLS_PER_FILE = 5000

_cache: dict[str, tuple[float, str]] = {}


def _static_dir() -> str:
    return os.path.join(os.path.dirname(os.path.dirname(__file__)), "..", "static")


def _read_json(name: str, default):
    try:
        with open(os.path.join(_static_dir(), name), encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, ValueError):
        return default


def _iso(dt: Optional[datetime]) -> str:
    if dt is None:
        return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _season_start(now: datetime) -> datetime:
    start_year = now.year if now.month >= 7 else now.year - 1
    return datetime(start_year, 7, 1)


def _cached(key: str, build):
    now = time.time()
    hit = _cache.get(key)
    if hit and hit[0] > now:
        return hit[1]
    value = build()
    _cache[key] = (now + CACHE_TTL_SECONDS, value)
    return value


def _urlset(entries: list[tuple[str, str]]) -> str:
    body = "".join(f"  <url>\n    <loc>{escape(loc)}</loc>\n    <lastmod>{lastmod}</lastmod>\n  </url>\n" for loc, lastmod in entries)
    return f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{body}</urlset>\n'


# ---------------------------------------------------------------- pages

def _build_time() -> str:
    info = _read_json("build-info.json", {})
    return info.get("built_at") or _iso(None)


def _page_entries() -> list[tuple[str, str]]:
    routes = _read_json("routes.json", {"public": [], "static_only": [], "server_rendered": []})
    built = _build_time()
    paths = list(routes.get("public", [])) + list(routes.get("static_only", []))
    # Server-rendered pages change with the odds feed, not the build.
    live = {p: _iso(None) for p in routes.get("server_rendered", [])}
    paths += list(live)
    # Blog posts: whatever the prerender actually wrote under static/blog/
    blog_dir = os.path.join(_static_dir(), "blog")
    if os.path.isdir(blog_dir):
        for slug in sorted(os.listdir(blog_dir)):
            if os.path.isfile(os.path.join(blog_dir, slug, "index.html")):
                paths.append(f"blog/{slug}")
    seen, out = set(), []
    for p in paths:
        if p in seen:
            continue
        seen.add(p)
        out.append((f"{DOMAIN}/{p}" if p else f"{DOMAIN}/", live.get(p, built)))
    return out


def _league_entries(db) -> list[tuple[str, str]]:
    """League hubs (/league/<slug>) for every competition with matches this
    season. They track the odds feed, so lastmod is now."""
    if db is None:
        return []
    from app.services import fixtures as fx
    from app.services.dropping_odds_page import page_leagues
    return ([(f"{DOMAIN}/league/{fx.LEAGUES[k][0]}", _iso(None)) for k in fx.active_leagues(db)]
            + [(f"{DOMAIN}/dropping-odds/{fx.LEAGUES[k][0]}", _iso(None)) for k in page_leagues(db)])


def sitemap_pages(db=None) -> str:
    return _cached("pages", lambda: _urlset(_page_entries() + _league_entries(db)))


# -------------------------------------------------------------- matches

def _match_entries(db: Session) -> list[tuple[str, str]]:
    now = datetime.utcnow()
    # Only matches with enough pre-kickoff price history to be indexable
    # (match_summary.INDEX_MIN_SNAPSHOTS); thinner ones are served noindex.
    from app.services.match_summary import INDEX_MIN_SNAPSHOTS
    from app.services.odds_quality import valid_snapshot_sql
    before = OddsSnapshot.fetched_at < Match.commence_time
    pinnacle = OddsSnapshot.bookmaker == 'pinnacle'
    # Apply the same preference as the match page, but aggregate once per
    # fixture instead of a correlated Pinnacle-exists lookup for every tick.
    counts = (
        db.query(OddsSnapshot.match_id,
                 func.max(case((pinnacle, 1), else_=0)).label('has_pinnacle'),
                 func.sum(case((before & pinnacle, 1), else_=0)).label('pin_count'),
                 func.sum(case((before, 1), else_=0)).label('all_count'),
                 func.max(case((before & pinnacle, OddsSnapshot.fetched_at))).label('pin_last'),
                 func.max(case((before, OddsSnapshot.fetched_at))).label('all_last'))
        .join(Match, Match.id == OddsSnapshot.match_id)
        .filter(Match.commence_time >= _season_start(now),
                OddsSnapshot.in_play.is_(False), valid_snapshot_sql(OddsSnapshot))
        .group_by(OddsSnapshot.match_id)
        .subquery()
    )
    preferred_count = case((counts.c.has_pinnacle == 1, counts.c.pin_count), else_=counts.c.all_count)
    last = case((counts.c.has_pinnacle == 1, counts.c.pin_last), else_=counts.c.all_last)
    rows = (
        db.query(Match.id, last)
        .join(counts, counts.c.match_id == Match.id)
        .filter(preferred_count >= INDEX_MIN_SNAPSHOTS)
        .order_by(Match.commence_time.desc())
        .all()
    )
    # Duplicate fixture records 301 to the survivor (services/fixtures.py).
    from app.services.fixtures import ghost_map
    ghosts = ghost_map(db)
    return [(f"{DOMAIN}/match/{mid}", _iso(last)) for mid, last in rows if mid not in ghosts]


def _match_parts(db: Session) -> list[list[tuple[str, str]]]:
    def build():
        entries = _match_entries(db)
        return [entries[i:i + MAX_URLS_PER_FILE] for i in range(0, len(entries), MAX_URLS_PER_FILE)] or [[]]
    return _cached("match_parts", build)


def sitemap_matches(db: Session, part: Optional[int] = None) -> Optional[str]:
    """part=None -> the single file (only valid when there is one part);
    part=N (1-based) -> that part. Returns None when the file doesn't exist."""
    parts = _match_parts(db)
    if part is None:
        return _urlset(parts[0]) if len(parts) == 1 else None
    if 1 <= part <= len(parts) and len(parts) > 1:
        return _urlset(parts[part - 1])
    return None


# ---------------------------------------------------------------- index

def sitemap_index(db: Session) -> str:
    parts = _match_parts(db)
    pages_lastmod = _build_time()
    items = [(f"{DOMAIN}/sitemap-pages.xml", pages_lastmod)]
    if len(parts) == 1:
        newest = max((lm for _, lm in parts[0]), default=_iso(None))
        items.append((f"{DOMAIN}/sitemap-matches.xml", newest))
    else:
        for i, p in enumerate(parts, 1):
            newest = max((lm for _, lm in p), default=_iso(None))
            items.append((f"{DOMAIN}/sitemap-matches-{i}.xml", newest))
    body = "".join(f"  <sitemap>\n    <loc>{escape(loc)}</loc>\n    <lastmod>{lm}</lastmod>\n  </sitemap>\n" for loc, lm in items)
    return f'<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{body}</sitemapindex>\n'
