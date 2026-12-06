import unittest
from datetime import date, datetime, timedelta
from types import SimpleNamespace

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from unittest.mock import patch

from app.api.deps import get_current_user
from app.api.steam_map import router
from app.models import Base, HistoricalMatch, Match, OddsSnapshot, TotalsSnapshot, get_db
from app.services import steam_map as sm

NOW = datetime(2026, 11, 20, 12, 0)
EPL = "soccer_epl"
FLAT = (2.00, 3.50, 4.00)
HOME_IN = (1.80, 3.70, 4.60)    # home +5.6 points, away -4.3
HOME_OUT = (2.25, 3.40, 3.40)   # home -5.5 points, away +4.5


class SteamMapTests(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(engine, tables=[Match.__table__, OddsSnapshot.__table__, TotalsSnapshot.__table__,
                                                 HistoricalMatch.__table__])
        self.db = sessionmaker(bind=engine)()
        self.n = 0

    def tearDown(self):
        self.db.close()

    def match(self, home, away, ko, prices, score=None, totals=None, league=EPL):
        """prices: {hours before kickoff: (home, draw, away)}; totals: {hours: (line, over, under)}"""
        self.n += 1
        mid = f"m{self.n}"
        self.db.add(Match(id=mid, sport_key=league, league_name="x", home_team=home, away_team=away, commence_time=ko))
        for hours, (h, d, a) in prices.items():
            self.db.add(OddsSnapshot(match_id=mid, bookmaker="pinnacle", home_odds=h, draw_odds=d, away_odds=a,
                                     fetched_at=ko - timedelta(hours=hours), in_play=False))
        for hours, (line, o, u) in (totals or {}).items():
            self.db.add(TotalsSnapshot(match_id=mid, line=line, over_odds=o, under_odds=u, fetched_at=ko - timedelta(hours=hours)))
        if score:
            self.db.add(HistoricalMatch(season="2627", league=league, match_date=ko.date(), home_team=home, away_team=away,
                                        fthg=score[0], ftag=score[1], ftr="H" if score[0] > score[1] else "A" if score[1] > score[0] else "D",
                                        psch=prices[min(prices)][0], pscd=prices[min(prices)][1], psca=prices[min(prices)][2],
                                        price_source="steamwatch_close"))
        self.db.commit()
        return mid

    def build(self):
        out = sm.build(self.db, NOW, facts_cache={})
        return out, {t["team"]: t for t in out["teams"]}

    def test_late_and_early_moves_land_in_the_right_window(self):
        ko = datetime(2026, 11, 1, 15, 0)
        # Late: flat until 12 hours out, then the home side is backed.
        self.match("Late", "A1", ko, {200: FLAT, 30: FLAT, 13: FLAT, 1: HOME_IN}, score=(2, 0))
        # Early: the move was done two days out, nothing after.
        self.match("Early", "A2", ko, {200: FLAT, 30: HOME_IN, 13: HOME_IN, 1: HOME_IN}, score=(0, 1))
        _, t = self.build()
        self.assertEqual({w: t["Late"]["windows"][w]["for"] for w in sm.WINDOWS}, {"12h": 1, "24h": 1, "open": 1})
        self.assertEqual({w: t["Early"]["windows"][w]["for"] for w in sm.WINDOWS}, {"12h": 0, "24h": 0, "open": 1})
        # The other side of the same move is "steamed against".
        self.assertEqual(t["A1"]["windows"]["12h"], {"matches": 1, "for": 0, "against": 1, "net": -1})

    def test_roi_uses_the_closing_price_and_needs_enough_matches(self):
        for i in range(sm.MIN_ROI_MATCHES):
            ko = datetime(2026, 9, 1, 15, 0) + timedelta(days=7 * i)
            self.match("Winners", f"Opp{i}", ko, {100: FLAT, 1: HOME_IN}, score=(1, 0) if i < 3 else (0, 0))
        _, t = self.build()
        # 3 wins at 1.80, 2 draws: (3 * 0.8 - 2) / 5 = +8%
        self.assertEqual((t["Winners"]["roi_matches"], t["Winners"]["wins"], t["Winners"]["roi"]), (5, 3, 8.0))
        self.assertIsNone(t["Opp0"]["roi"])   # one match is not a record

    def test_postponed_fixture_is_counted_once(self):
        old = datetime(2026, 9, 16, 19, 0)
        # The original date kept prices right up to its kickoff, then the game moved.
        self.match("Levante", "Athletic", old, {100: FLAT, 1: HOME_OUT})
        self.match("Levante", "Athletic", datetime(2026, 10, 21, 18, 0), {100: FLAT, 1: FLAT}, score=(3, 1))
        # A stale row with no price near kickoff is ignored altogether.
        self.match("Ghost", "Town", old, {300: FLAT})
        out, t = self.build()
        self.assertEqual(out["matches"], 1)
        self.assertEqual((t["Levante"]["matches"], t["Levante"]["windows"]["open"]["against"]), (1, 0))
        self.assertEqual(t["Levante"]["roi_matches"], 1)
        self.assertNotIn("Ghost", t)

    def test_goals_lean_and_upcoming_flag(self):
        for i in range(sm.MIN_LEAN_MATCHES):
            ko = datetime(2026, 9, 1, 15, 0) + timedelta(days=7 * i)
            # Line 2.5 at evens moves to 2.75 with the over still favoured: an over move.
            self.match("Overs", f"O{i}", ko, {100: FLAT, 1: FLAT}, totals={100: (2.5, 1.95, 1.95), 1: (2.75, 1.90, 2.00)})
            self.match("Unders", f"U{i}", ko, {100: FLAT, 1: FLAT}, totals={100: (2.5, 1.95, 1.95), 1: (2.25, 2.00, 1.90)})
            self.match("Overs2", f"P{i}", ko, {100: FLAT, 1: FLAT}, totals={100: (2.5, 1.95, 1.95), 1: (2.75, 1.90, 2.00)})
        soon = NOW + timedelta(days=2)
        a = self.match("Overs", "Overs2", soon, {10: FLAT})
        b = self.match("Overs", "Unders", soon, {10: FLAT})
        self.match("Overs", "Far", NOW + timedelta(days=30), {10: FLAT})
        out, t = self.build()
        self.assertEqual((t["Overs"]["goals_over"], t["Overs"]["goals_under"], t["Unders"]["goals_under"]), (8, 0, 8))
        up = {u["match_id"]: u for u in out["upcoming"]}
        self.assertEqual(set(up), {a, b})
        self.assertEqual((up[a]["goals_lean"], up[b]["goals_lean"]), ("over", None))
        self.assertEqual(up[a]["home_odds"], 2.00)

    def test_other_leagues_and_in_play_prices_are_left_out(self):
        ko = datetime(2026, 11, 1, 15, 0)
        self.match("Stoke", "Wrexham", ko, {100: FLAT, 1: HOME_IN}, league="soccer_efl_champ")
        mid = self.match("Home", "Away", ko, {100: FLAT, 1: FLAT})
        self.db.add(OddsSnapshot(match_id=mid, bookmaker="pinnacle", home_odds=1.2, draw_odds=6.0, away_odds=15.0,
                                 fetched_at=ko - timedelta(minutes=5), in_play=True))
        self.db.commit()
        _, t = self.build()
        self.assertNotIn("Stoke", t)
        self.assertEqual(t["Home"]["windows"]["open"]["for"], 0)


class SteamMapPaywallTests(unittest.TestCase):
    def setUp(self):
        self.app = FastAPI()
        self.app.include_router(router)
        self.app.dependency_overrides[get_db] = lambda: None
        self.client = TestClient(self.app)

    def test_guest_and_unpaid_are_blocked(self):
        self.app.dependency_overrides[get_current_user] = lambda: None
        self.assertEqual(self.client.get("/steam-map").status_code, 401)
        for status in (None, "canceled", "past_due"):
            self.app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(
                subscription=SimpleNamespace(status=status) if status else None)
            self.assertEqual(self.client.get("/steam-map").status_code, 403)

    def test_subscriber_gets_the_map(self):
        self.app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(subscription=SimpleNamespace(status="active"))
        with patch("app.api.steam_map.sm.payload", return_value={"teams": []}):
            self.assertEqual(self.client.get("/steam-map").json(), {"teams": []})


if __name__ == "__main__":
    unittest.main()
