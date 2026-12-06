import sys
import unittest
from dataclasses import dataclass
from datetime import datetime, timedelta
from types import SimpleNamespace
from typing import Optional
from unittest.mock import patch

from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.models import Base, Match, PostedTweet


@dataclass
class Status:
    ok: bool
    detail: str = ""
    tweet_id: Optional[str] = None


sent = []


def fake_post(text):
    sent.append(text)
    return Status(ok=True, tweet_id=str(len(sent)))


# tweepy is not installed for tests, so stand in for the poster module.
with patch.dict(sys.modules, {"app.services.twitter_poster": SimpleNamespace(post_tweet=fake_post, TwitterStatus=Status)}):
    from app.services import tweet_generator as tg


# SQLite will not auto-number a BigInteger key, so number the rows here.
@event.listens_for(PostedTweet, "before_insert")
def _number(mapper, connection, row):
    if row.id is None:
        row.id = len(sent)


class AlertTweetTests(unittest.TestCase):
    def setUp(self):
        sent.clear()
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(engine, tables=[Match.__table__, PostedTweet.__table__])
        self.db = sessionmaker(bind=engine)()

    def tearDown(self):
        self.db.close()

    def fire(self, n):
        m = Match(id=f"m{n}", sport_key="soccer_epl", league_name="EPL", home_team=f"Home{n}", away_team=f"Away{n}",
                  commence_time=datetime.utcnow() + timedelta(minutes=40))
        self.db.add(m)
        self.db.commit()
        return tg.post_late_steam_tweet(self.db, m, f"Home{n}", 2.10, 1.85, 6.4, 40)

    def test_tweets_alternate_full_then_teaser(self):
        for n in range(4):
            self.assertTrue(self.fire(n).ok)
        self.assertEqual(["1.85" in t for t in sent], [True, False, True, False])

    def test_teaser_hides_side_price_and_move(self):
        self.fire(0)
        self.fire(1)
        teaser = sent[1]
        self.assertIn("Home1 🆚", teaser)
        self.assertIn("KO in 40 min", teaser)
        for hidden in ("2.10", "1.85", "6.4", "→", "implied"):
            self.assertNotIn(hidden, teaser)
        self.assertEqual(teaser.count("Home1"), 1)

    def test_both_kinds_carry_the_pro_link_and_fit_a_tweet(self):
        self.fire(0)
        self.fire(1)
        for t in sent:
            self.assertIn("https://www.steamwatch.io/pro", t)
            self.assertLessEqual(len(t), 280)

    def test_still_one_tweet_per_match(self):
        self.fire(0)
        m = self.db.get(Match, "m0")
        self.assertFalse(tg.post_late_steam_tweet(self.db, m, "Draw", 3.4, 3.1, 4.1, 30).ok)
        self.assertEqual(len(sent), 1)


if __name__ == "__main__":
    unittest.main()
