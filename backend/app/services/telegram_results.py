"""The sent-alert ledger is the only selection/price source for alert reporting."""
from datetime import datetime
from types import SimpleNamespace
from app.models import SyndicateAlert, Match, SteamMove, AlertResult, AlertPrice, AlertStake


# The published alert record starts here (Neil, 2026-11-27). The alert
# rules were changed several times in August 2026 (window widened on the
# 14th and 22nd, threshold raised on the 24th), so alerts sent before
# September were produced by a different model from the one in use now.
# Every place that shows the record states this start date.
ALERT_RECORD_START = datetime(2026, 9, 1)


def alert_record_start(season_start):
    """Later of the season start and ALERT_RECORD_START."""
    return max(season_start, ALERT_RECORD_START)


def alert_moves(db, since=None, league=None, until=None):
    query = db.query(SyndicateAlert, Match).join(Match, Match.id == SyndicateAlert.match_id).filter(
        SyndicateAlert.market == '1x2', SyndicateAlert.outcome.in_(['home', 'away', 'draw']))
    if since is not None:
        query = query.filter(SyndicateAlert.alerted_at >= since)
    if until is not None:
        query = query.filter(SyndicateAlert.alerted_at < until)
    if league:
        query = query.filter(Match.sport_key == league)
    pairs = query.order_by(SyndicateAlert.alerted_at.desc()).all()
    ids = [a.match_id for a, _ in pairs]
    scores = {}
    # Legacy score evidence is allowed; legacy selections and prices never are.
    if ids:
        for result in db.query(SteamMove).filter(SteamMove.match_id.in_(ids), SteamMove.result_updated == True,
                SteamMove.home_score.isnot(None), SteamMove.away_score.isnot(None)).order_by(SteamMove.detected_at):
            scores[result.match_id] = (result.home_score, result.away_score)
        for result in db.query(AlertResult).filter(AlertResult.match_id.in_(ids)):
            scores[result.match_id] = (result.home_score, result.away_score)
    prices = {p.alert_id: p for p in db.query(AlertPrice).filter(AlertPrice.alert_id.in_([a.id for a, _ in pairs])).all()} if pairs else {}
    stakes = {s.alert_id: s.units for s in db.query(AlertStake).filter(AlertStake.alert_id.in_([a.id for a, _ in pairs])).all()} if pairs else {}
    output = []
    for alert, match in pairs:
        price = prices.get(alert.id)
        score = scores.get(match.id)
        h, a = score if score else (None, None)
        won = None if score is None else (h > a if alert.outcome == 'home' else a > h if alert.outcome == 'away' else h == a)
        baseline_probability = 1 / alert.odds_at_alert - alert.movement_percent / 100
        baseline = 1 / baseline_probability if baseline_probability > 0 else alert.odds_at_alert
        name = match.home_team if alert.outcome == 'home' else match.away_team if alert.outcome == 'away' else f'Draw: {match.home_team} v {match.away_team}'
        output.append(SimpleNamespace(id=alert.id, match_id=match.id, sport_key=match.sport_key,
            outcome=alert.outcome, team_name=name, opening_odds=baseline, previous_odds=baseline,
            current_odds=price.odds if price else alert.odds_at_alert,
            stake_units=stakes.get(alert.id, 1.0),
            pinnacle_odds=alert.odds_at_alert,
            tracked_bookmaker=price.bookmaker if price else 'Pinnacle',
            price_basis=price.basis if price else 'legacy_pinnacle',
            price_captured_at=price.captured_at if price else alert.alerted_at,
            movement_percent=alert.movement_percent,
            detected_at=alert.alerted_at, match_commence_time=match.commence_time,
            minutes_before_kickoff=int((match.commence_time-alert.alerted_at).total_seconds()/60),
            result_updated=score is not None, won=won, home_score=h, away_score=a))
    return output
