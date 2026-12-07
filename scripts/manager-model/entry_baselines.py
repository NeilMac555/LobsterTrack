"""Deterministic, pre-match club priors; adjustments never count as manager impact."""
from datetime import datetime
from statistics import mean

DOMESTIC = {8, 82, 301, 384, 564}
PROMOTED_OFFSET = 130
ANNUAL_REVERSION = 0.10
EUROPEAN_OFFSETS = {2: -40, 5: -120, 2286: -200}


class EntryBaselines:
    def __init__(self, seasons, rating, now):
        self.rating = rating
        self.rosters = {}
        self.last_seen = {}
        self.adjustments = []
        self.season_audit = []
        self.events = []
        for season in seasons:
            if season['league_id'] not in DOMESTIC:
                continue
            fixtures = [f for f in season.get('fixtures', []) if f.get('starting_at')]
            if not fixtures:
                continue
            start = min(f['starting_at'] for f in fixtures)
            roster = {t['id'] for f in fixtures for t in f.get('participants', [])}
            self.events.append((start, 1, season['league_id'], season['name'], roster))
        first_year = min(int(s['name'][:4]) for s in seasons)
        for year in range(first_year, int(now[:4]) + 1):
            self.events.append((f'{year}-07-01 00:00:00', 0, 0, str(year), set()))
        self.events.sort(key=lambda e: e[:4])
        self.index = 0

    def set_rating(self, team_id, value, date, reason):
        previous = self.rating.get(team_id)
        self.rating[team_id] = value
        self.adjustments.append({'date': date, 'team_id': team_id, 'reason': reason,
                                 'previous': previous, 'rating': value,
                                 'adjustment': value - (previous if previous is not None else 1500)})

    def advance(self, date):
        while self.index < len(self.events) and self.events[self.index][0] <= date:
            when, kind, league, season, roster = self.events[self.index]
            self.index += 1
            if kind == 0:
                for tid, value in list(self.rating.items()):
                    self.set_rating(tid, 1500 + (value - 1500) * (1 - ANNUAL_REVERSION),
                                    when, 'annual_reversion')
                continue
            previous = self.rosters.get(league)
            league_mean = mean(self.rating[t] for t in previous) if previous else 1500
            for tid in sorted(roster):
                if previous is None:
                    self.set_rating(tid, 1500, when, 'initial_domestic_cohort')
                elif tid not in previous:
                    self.set_rating(tid, league_mean - PROMOTED_OFFSET, when, 'domestic_entry')
            self.rosters[league] = roster
            self.season_audit.append({'league_id': league, 'season': season, 'date': when,
                                     'previous_cohort_mean': league_mean,
                                     'entry_rating': league_mean - PROMOTED_OFFSET if previous else 1500,
                                     'mean': mean(self.rating[t] for t in roster)})

    def prepare(self, tid, league, date):
        domestic_pool = set().union(*self.rosters.values()) if self.rosters else set()
        last = self.last_seen.get(tid)
        stale = last and (datetime.fromisoformat(date) - datetime.fromisoformat(last)).days >= 365
        if tid not in self.rating or (tid not in domestic_pool and stale):
            pool_mean = mean(self.rating[t] for t in domestic_pool) if domestic_pool else 1500
            prior = pool_mean + EUROPEAN_OFFSETS.get(league, -PROMOTED_OFFSET)
            self.set_rating(tid, prior, date, 'external_entry' if last is None else 'external_reentry')
            # Prior is assigned once, including when a trophy cutoff precedes its first game.
            self.last_seen[tid] = date


def recalculate_award(award, rating, counts, names):
    winner = award['team_id']
    rivals = [tid for tid in award['field'] if tid != winner]
    rival = max(rivals, key=lambda tid: (rating[tid], -tid))
    gap = rating[winner] - rating[rival]
    multiplier = max(0.25, min(2, 1 - gap / 200))
    return {**award, 'precompetition_elo': round(rating[winner], 6),
            'strongest_rival': names.get(rival, str(rival)), 'strongest_rival_id': rival,
            'strongest_rival_elo': round(rating[rival], 6), 'elo_gap': round(gap, 6),
            'multiplier': multiplier, 'half_bonus': award['base'] * multiplier * 0.5,
            'full_bonus': award['base'] * multiplier,
            'winner_precompetition_matches': counts[winner],
            'field_teams_under_20_matches': sum(counts[t] < 20 for t in award['field'])}


def check_coach_overlaps(logs):
    """Stop publication for any cross-club assignments within seven calendar days."""
    for coach_id, entries in logs.items():
        ordered = sorted(entries, key=lambda e: (e['date'], e['fixture_id']))
        for previous, current in zip(ordered, ordered[1:]):
            days = (datetime.fromisoformat(current['date']) - datetime.fromisoformat(previous['date'])).days
            if days <= 7 and previous['team_id'] != current['team_id']:
                raise AssertionError(f"Coach {coach_id} cross-club overlap: {previous['fixture_id']} / {current['fixture_id']}")
