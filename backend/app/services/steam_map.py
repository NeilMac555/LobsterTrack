"""Team Steam Map: which teams the market keeps backing or opposing.

For every finished top-five-league match this season we compare the Pinnacle
1X2 price at three reference points (first recorded, 24 hours out, 12 hours
out) with the closing price, and the first goals line with the closing goals
line. Per team that gives:

  - how often its price shortened ("steamed for") or lengthened ("steamed
    against") by MOVE_PP or more in each window;
  - the return from backing it every match at the closing price;
  - how often the goals line in its matches rose or fell.

Upcoming fixtures are then listed with both teams' records beside them, so a
member can see where a move has tended to come before it happens.

Everything here is a description of past price movement. It is not the alert
rule and shares no thresholds with it.
"""
from __future__ import annotations

import threading
import time
from datetime import datetime, timedelta
from typing import Optional

from sqlalchemy import case, func, text, tuple_
from sqlalchemy.orm import Session

from app.models import HistoricalMatch, Match, OddsSnapshot, TotalsSnapshot

LEAGUES = {
    "soccer_epl": "Premier League",
    "soccer_spain_la_liga": "La Liga",
    "soccer_italy_serie_a": "Serie A",
    "soccer_germany_bundesliga": "Bundesliga",
    "soccer_france_ligue_one": "Ligue 1",
}
WINDOWS = {"12h": 12, "24h": 24, "open": None}

MOVE_PP = 0.03            # 3 points of implied probability, the site's public "steam" definition
GOALS_MOVE = 0.10         # change in the goals level (line plus price) that counts as a move
GOALS_PER_PROB = 3.57     # a quarter-goal step in the line is worth about 7 points of over probability
CLOSE_MAX_AGE = timedelta(hours=3)   # a "close" older than this is a postponed or stale fixture
FINISHED_AFTER = timedelta(hours=3)
MIN_ROI_MATCHES = 5
MIN_LEAN_MATCHES = 8
LEAN_SCORE = 0.5          # combined (over - under) share of both teams needed to flag a fixture
UPCOMING_DAYS = 7
PAYLOAD_TTL = 1800

_facts: dict[str, Optional[dict]] = {}
_payload: Optional[tuple[float, dict]] = None
_lock = threading.Lock()


def season_start(now: datetime) -> datetime:
    return datetime(now.year if now.month >= 7 else now.year - 1, 7, 1)


def season_code(now: datetime) -> str:
    y = season_start(now).year % 100
    return f"{y:02d}{(y + 1) % 100:02d}"


def season_label(now: datetime) -> str:
    y = season_start(now).year
    return f"{y}/{(y + 1) % 100:02d}"


def _probs(h, d, a) -> Optional[tuple[float, float]]:
    """No-margin home and away probabilities, or None for a broken book."""
    if not h or not d or not a or min(h, d, a) <= 1:
        return None
    t = 1 / h + 1 / d + 1 / a
    return (1 / h) / t, (1 / a) / t


def goals_level(line, over, under) -> Optional[float]:
    """The goals line adjusted for which side is odds-on, so a move in the
    price and a move in the line land on one scale."""
    if line is None or not over or not under or min(over, under) <= 1:
        return None
    p_over = (1 / over) / (1 / over + 1 / under)
    return line + (p_over - 0.5) * GOALS_PER_PROB


def _snap_filter(q):
    return q.filter(
        OddsSnapshot.bookmaker == "pinnacle",
        OddsSnapshot.in_play.is_(False),
        OddsSnapshot.home_odds > 1, OddsSnapshot.draw_odds > 1, OddsSnapshot.away_odds > 1,
    )


def _hours_before(db: Session, col, hours: int):
    """`col - hours` in SQL. Date arithmetic is the one thing SQLite (tests)
    and Postgres (production) spell differently."""
    if db.get_bind().dialect.name == "sqlite":
        return func.datetime(col, f"-{hours} hours")
    return col - text(f"interval '{hours} hours'")


def _chunks(items: list, size: int = 400):
    for i in range(0, len(items), size):
        yield items[i:i + size]


def load_facts(db: Session, matches: list[Match]) -> dict[str, Optional[dict]]:
    """Price movement for finished matches: {match id: facts}, with None for
    a match we never held a genuine closing price for (postponed,
    rescheduled, not covered).

    Two passes per market instead of several queries per match: one grouped
    scan finds *when* each reference snapshot was taken, one lookup fetches
    those snapshots. A season is a few hundred matches and millions of
    snapshots, so per-match queries would hold a connection for minutes.
    """
    out: dict[str, Optional[dict]] = {m.id: None for m in matches}
    by_id = {m.id: m for m in matches}
    hour_windows = {w: h for w, h in WINDOWS.items() if h is not None}

    for ids in _chunks(list(by_id)):
        at = OddsSnapshot.fetched_at
        cols = [OddsSnapshot.match_id, func.min(at).label("first_at"), func.max(at).label("close_at")]
        for w, h in hour_windows.items():
            cols.append(func.max(case((at <= _hours_before(db, Match.commence_time, h), at), else_=None)).label(f"at_{w}"))
        times = _snap_filter(db.query(*cols).join(Match, Match.id == OddsSnapshot.match_id)).filter(
            OddsSnapshot.match_id.in_(ids), at < Match.commence_time).group_by(OddsSnapshot.match_id).all()

        wanted: dict[tuple, None] = {}
        for r in times:
            for ts in (r.first_at, r.close_at, *(getattr(r, f"at_{w}") for w in hour_windows)):
                if ts is not None:
                    wanted[(r.match_id, ts)] = None
        snaps: dict[tuple, tuple] = {}
        for pairs in _chunks(list(wanted)):
            for s in _snap_filter(db.query(OddsSnapshot)).filter(
                    tuple_(OddsSnapshot.match_id, OddsSnapshot.fetched_at).in_(pairs)).all():
                snaps[(s.match_id, s.fetched_at)] = (s.home_odds, s.draw_odds, s.away_odds)

        tat = TotalsSnapshot.fetched_at
        t_times = db.query(TotalsSnapshot.match_id, func.min(tat).label("first_at"), func.max(tat).label("last_at")) \
            .join(Match, Match.id == TotalsSnapshot.match_id).filter(
                TotalsSnapshot.match_id.in_(ids), tat < Match.commence_time,
                TotalsSnapshot.over_odds > 1, TotalsSnapshot.under_odds > 1).group_by(TotalsSnapshot.match_id).all()
        t_wanted = {(r.match_id, ts): None for r in t_times for ts in (r.first_at, r.last_at)}
        t_snaps: dict[tuple, tuple] = {}
        for pairs in _chunks(list(t_wanted)):
            for s in db.query(TotalsSnapshot).filter(
                    tuple_(TotalsSnapshot.match_id, TotalsSnapshot.fetched_at).in_(pairs),
                    TotalsSnapshot.over_odds > 1, TotalsSnapshot.under_odds > 1).all():
                t_snaps[(s.match_id, s.fetched_at)] = (s.line, s.over_odds, s.under_odds)
        t_by_match = {r.match_id: r for r in t_times}

        for r in times:
            ko = by_id[r.match_id].commence_time
            close = snaps.get((r.match_id, r.close_at))
            if not close or ko - r.close_at > CLOSE_MAX_AGE:
                continue
            p_close = _probs(*close)
            moves: dict[str, Optional[tuple[float, float]]] = {}
            for w, h in WINDOWS.items():
                if h is None:
                    ref_at = r.first_at
                    # An "opening" price taken inside the last day is not an opening price.
                    ok = ref_at is not None and ko - ref_at >= timedelta(hours=24)
                else:
                    ref_at = getattr(r, f"at_{w}")
                    # Nothing within a day of the reference point: no fair comparison.
                    ok = ref_at is not None and (ko - timedelta(hours=h)) - ref_at <= timedelta(hours=24)
                p_ref = _probs(*snaps[(r.match_id, ref_at)]) if ok and (r.match_id, ref_at) in snaps else None
                moves[w] = (p_close[0] - p_ref[0], p_close[1] - p_ref[1]) if p_ref else None

            goals = None
            t = t_by_match.get(r.match_id)
            if t and ko - t.last_at <= CLOSE_MAX_AGE and ko - t.first_at >= timedelta(hours=24):
                first, last = t_snaps.get((r.match_id, t.first_at)), t_snaps.get((r.match_id, t.last_at))
                a = goals_level(*first) if first else None
                b = goals_level(*last) if last else None
                goals = b - a if a is not None and b is not None else None
            out[r.match_id] = {"close": close, "moves": moves, "goals": goals}
    return out


def _new_team(name: str, league: str) -> dict:
    return {
        "team": name, "league": league, "matches": 0,
        "windows": {w: {"matches": 0, "for": 0, "against": 0} for w in WINDOWS},
        "roi_matches": 0, "_pl": 0.0, "wins": 0,
        "goals_matches": 0, "goals_over": 0, "goals_under": 0,
    }


def build(db: Session, now: Optional[datetime] = None, facts_cache: Optional[dict] = None) -> dict:
    now = now or datetime.utcnow()
    cache = _facts if facts_cache is None else facts_cache
    start = season_start(now)

    finished = db.query(Match).filter(
        Match.sport_key.in_(LEAGUES), Match.commence_time >= start,
        Match.commence_time < now - FINISHED_AFTER).order_by(Match.commence_time).all()

    # One fixture per pairing: a rescheduled game leaves its old row behind,
    # and each side hosts the other once a league season, so the latest row
    # that has a real closing price is the one that was played.
    played: dict[tuple, tuple[Match, dict]] = {}
    cache.update(load_facts(db, [m for m in finished if m.id not in cache]))
    for m in finished:
        f = cache[m.id]
        if f:
            played[(m.sport_key, m.home_team, m.away_team)] = (m, f)

    results = {
        (h.league, h.home_team, h.away_team): h
        for h in db.query(HistoricalMatch).filter(
            HistoricalMatch.season == season_code(now), HistoricalMatch.league.in_(LEAGUES),
            HistoricalMatch.fthg.isnot(None), HistoricalMatch.ftag.isnot(None)).all()
    }

    teams: dict[tuple, dict] = {}
    for key, (m, f) in played.items():
        res = results.get(key)
        if res and abs((res.match_date - m.commence_time.date()).days) > 1:
            res = None   # a result for a different date is not this match's result
        for side, name in ((0, m.home_team), (1, m.away_team)):
            t = teams.setdefault((m.sport_key, name), _new_team(name, m.sport_key))
            t["matches"] += 1
            for w, mv in f["moves"].items():
                if mv is None:
                    continue
                tw = t["windows"][w]
                tw["matches"] += 1
                tw["for"] += mv[side] >= MOVE_PP
                tw["against"] += mv[side] <= -MOVE_PP
            if res:
                price = f["close"][0] if side == 0 else f["close"][2]
                won = (res.fthg > res.ftag) if side == 0 else (res.ftag > res.fthg)
                t["roi_matches"] += 1
                t["wins"] += won
                t["_pl"] += (price - 1) if won else -1
            if f["goals"] is not None:
                t["goals_matches"] += 1
                t["goals_over"] += f["goals"] >= GOALS_MOVE
                t["goals_under"] += f["goals"] <= -GOALS_MOVE

    rows = []
    for t in teams.values():
        pl = t.pop("_pl")
        t["roi"] = round(100 * pl / t["roi_matches"], 1) if t["roi_matches"] >= MIN_ROI_MATCHES else None
        for tw in t["windows"].values():
            tw["net"] = tw["for"] - tw["against"]
        rows.append(t)
    rows.sort(key=lambda t: (t["league"], t["team"]))

    upcoming = []
    for m in db.query(Match).filter(
            Match.sport_key.in_(LEAGUES), Match.commence_time > now,
            Match.commence_time <= now + timedelta(days=UPCOMING_DAYS)).order_by(Match.commence_time).all():
        latest = (_snap_filter(db.query(OddsSnapshot)).filter(OddsSnapshot.match_id == m.id)
                  .order_by(OddsSnapshot.fetched_at.desc()).first())
        if not latest:
            continue
        h, a = teams.get((m.sport_key, m.home_team)), teams.get((m.sport_key, m.away_team))
        score = None
        if h and a and h["goals_matches"] >= MIN_LEAN_MATCHES and a["goals_matches"] >= MIN_LEAN_MATCHES:
            score = (h["goals_over"] - h["goals_under"]) / h["goals_matches"] \
                  + (a["goals_over"] - a["goals_under"]) / a["goals_matches"]
        upcoming.append({
            "match_id": m.id, "league": m.sport_key, "home_team": m.home_team, "away_team": m.away_team,
            "commence_time": m.commence_time.isoformat() + "Z",
            "home_odds": latest.home_odds, "draw_odds": latest.draw_odds, "away_odds": latest.away_odds,
            "goals_lean": None if score is None else ("over" if score >= LEAN_SCORE else "under" if score <= -LEAN_SCORE else None),
        })

    return {
        "season": season_label(now),
        "as_of": now.isoformat() + "Z",
        "leagues": [{"key": k, "name": v} for k, v in LEAGUES.items()],
        "windows": list(WINDOWS),
        "matches": len(played),
        "teams": rows,
        "upcoming": upcoming,
    }


def payload(db: Session) -> dict:
    """Cached build. The first call after a restart reads every finished
    match once; later calls only read matches finished since."""
    global _payload
    if _payload and _payload[0] > time.time():
        return _payload[1]
    with _lock:
        if _payload and _payload[0] > time.time():
            return _payload[1]
        out = build(db)
        _payload = (time.time() + PAYLOAD_TTL, out)
        return out
