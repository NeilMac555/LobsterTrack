import asyncio
import unittest
from datetime import datetime, timedelta
from types import SimpleNamespace
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.models import AlertPrice, AlertStake, Base, Match, SyndicateAlert
from app.services import syndicate_alerter as sa
from app.services.telegram_notifier import TelegramNotifier

APPROVED = """🚨 LATE SHARP ACTION

Brest vs Paris FC
→ ██████ @ █.██
↓ █.█pp implied prob
💰 Best price: █.██ @ ██████
⏱ Kickoff: 40m

🔒 Side and price are live for Pro members now.

Get full access to the new and improved SteamWatch Pro:
https://www.steamwatch.io/pro
Code STEAM50, 50% off for life"""


class Response:
    status_code, text = 200, "{}"


class FakeClient:
    sent = []

    def __init__(self, **kwargs):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *a):
        pass

    async def post(self, url, json=None):
        FakeClient.sent.append(json)
        return Response()


def notifier(teaser="@free", pro="-100123"):
    n = TelegramNotifier()
    n.bot_token, n.base_url, n.channel_id, n.teaser_channel_id = "t", "https://example.invalid/bot", pro, teaser
    return n


class TeaserTextTests(unittest.TestCase):
    def test_wording_is_the_approved_text(self):
        self.assertEqual(TelegramNotifier.render_teaser("Brest", "Paris FC", 40), APPROVED)

    def test_only_the_match_and_kickoff_time_vary(self):
        a = TelegramNotifier.render_teaser("Brest", "Paris FC", 40).splitlines()
        b = TelegramNotifier.render_teaser("Arsenal", "Chelsea", 185).splitlines()
        self.assertEqual([i for i, (x, y) in enumerate(zip(a, b)) if x != y], [2, 6])
        self.assertEqual(b[6], "⏱ Kickoff: 3h 5m")


class SendTeaserTests(unittest.TestCase):
    def setUp(self):
        FakeClient.sent = []
        self.client = patch("app.services.telegram_notifier.httpx.AsyncClient", FakeClient)
        self.client.start()

    def tearDown(self):
        self.client.stop()

    def test_goes_to_the_teaser_channel_not_the_pro_channel(self):
        self.assertTrue(asyncio.run(notifier().send_teaser("Brest", "Paris FC", 40)))
        self.assertEqual([m["chat_id"] for m in FakeClient.sent], ["@free"])
        self.assertEqual(FakeClient.sent[0]["text"], APPROVED)

    def test_nothing_is_sent_without_a_teaser_channel(self):
        self.assertFalse(asyncio.run(notifier(teaser="").send_teaser("Brest", "Paris FC", 40)))
        self.assertEqual(FakeClient.sent, [])

    def test_a_teaser_is_never_posted_into_the_pro_channel(self):
        self.assertFalse(asyncio.run(notifier(teaser="-100123").send_teaser("Brest", "Paris FC", 40)))
        self.assertEqual(FakeClient.sent, [])


class Notifier:
    """Stands in for the real notifier inside the alerter."""
    def __init__(self, alert_ok=True, teaser_error=False):
        self.alerts, self.teasers, self.alert_ok, self.teaser_error = [], [], alert_ok, teaser_error

    async def send_syndicate_alert(self, **kw):
        self.alerts.append(kw)
        return self.alert_ok

    async def send_teaser(self, home, away, minutes):
        if self.teaser_error:
            raise RuntimeError("telegram down")
        self.teasers.append((home, away, minutes))
        return True


class AlerterTeaserTests(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(engine, tables=[Match.__table__, SyndicateAlert.__table__, AlertPrice.__table__, AlertStake.__table__])
        self.db = sessionmaker(bind=engine)()
        self.match = Match(id="m1", sport_key="soccer_france_ligue_one", league_name="Ligue 1",
                           home_team="Brest", away_team="Paris FC",
                           commence_time=datetime.utcnow() + timedelta(minutes=40))
        self.db.add(self.match)
        self.db.commit()

    def tearDown(self):
        self.db.close()

    def fire(self, n, outcome="home", name="Brest"):
        async def no_best_price(**kw):
            return None
        import sys
        from app.services import best_price_lookup
        no_tweets = SimpleNamespace(post_late_steam_tweet=lambda *a, **k: None)
        with patch.object(sa, "telegram_notifier", n), \
                patch.object(best_price_lookup, "find_best_alternative_price", no_best_price), \
                patch.dict(sys.modules, {"app.services.tweet_generator": no_tweets}):
            sent = asyncio.run(sa.syndicate_alerter._send_alert_if_new(
                self.db, self.match, "1x2", outcome, outcome[0].upper(), name, 3.59, 3.30, 4.2, 40))
        self.db.commit()
        return sent

    def test_teaser_follows_the_pro_alert_and_carries_no_alert_details(self):
        n = Notifier()
        self.assertTrue(self.fire(n))
        self.assertEqual(len(n.alerts), 1)
        self.assertEqual(n.teasers, [("Brest", "Paris FC", 40)])

    def test_one_teaser_per_match(self):
        n = Notifier()
        self.fire(n)
        self.fire(n, outcome="draw", name="Draw")
        self.assertEqual((len(n.alerts), len(n.teasers)), (2, 1))

    def test_no_teaser_when_the_pro_alert_did_not_send(self):
        n = Notifier(alert_ok=False)
        self.assertFalse(self.fire(n))
        self.assertEqual(n.teasers, [])
        self.assertEqual(self.db.query(SyndicateAlert).count(), 0)

    def test_a_teaser_failure_does_not_lose_the_pro_alert(self):
        n = Notifier(teaser_error=True)
        self.assertTrue(self.fire(n))
        self.assertEqual(self.db.query(SyndicateAlert).count(), 1)


if __name__ == "__main__":
    unittest.main()
