import json
import re
import unittest
from datetime import datetime, timedelta
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.models import Base, Match, OddsSnapshot
from app.services.match_page import _render
from app.services.match_summary import match_summary
from app.services.sitemap import _match_entries


class MatchIndexingTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine('sqlite://')
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.ko = datetime.utcnow() + timedelta(days=1)

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def fixture(self, mid, valid=12, invalid=0, exchange=0):
        m = Match(id=mid, sport_key='soccer_epl', league_name='Premier League',
                  home_team=mid, away_team='Visitors', commence_time=self.ko)
        self.db.add(m)
        for count, values, book in [(valid, (2, 3.5, 4), 'pinnacle'),
                                     (invalid, (1.68, 3.2, 3.25), 'pinnacle'),
                                     (exchange, (2, 3.5, 4), 'betfair_ex_eu')]:
            for i in range(count):
                self.db.add(OddsSnapshot(match_id=mid, bookmaker=book,
                    home_odds=values[0], draw_odds=values[1], away_odds=values[2],
                    fetched_at=self.ko-timedelta(minutes=60+i), in_play=False))
        self.db.commit()
        return m

    def test_sitemap_and_page_agree_on_valid_preferred_history(self):
        cases = [self.fixture('eligible'), self.fixture('invalid', valid=0, invalid=12),
                 self.fixture('mixed', valid=1, exchange=12),
                 self.fixture('exchange-only', valid=0, exchange=12)]
        with patch('app.services.fixtures.ghost_map', return_value={}):
            urls = {url for url, _ in _match_entries(self.db)}
        for m in cases:
            self.assertEqual(f'https://www.steamwatch.io/match/{m.id}' in urls,
                             match_summary(self.db, m)['indexable'], m.id)
        self.assertEqual(len(urls), 2)

    def test_bootstrap_retains_each_fixture_identity_and_analysis(self):
        for name in ['Juventus', 'Nice']:
            m = self.fixture(name)
            with patch('app.services.match_page._shell', return_value='<head><!--PRERENDER:HEAD--></head><main><!--PRERENDER:CONTENT--></main>'), \
                 patch('app.services.match_page._xg_note', return_value=''), \
                 patch('app.services.fixtures.related_matches', return_value=[]):
                html = _render(self.db, m)
            data = json.loads(re.search(r'<script id="match-page-summary" type="application/json">(.*?)</script>', html).group(1))
            self.assertEqual(data['match_id'], name)
            self.assertIn(name, data['title'])
            self.assertTrue(data['fair']['rows'])
            self.assertIn(f'href="https://www.steamwatch.io/match/{name}"', html)
            self.assertEqual(html.count('rel="canonical"'), 1)


if __name__ == '__main__':
    unittest.main()
