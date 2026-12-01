import unittest
from datetime import datetime, timezone, timedelta
from unittest.mock import patch
from app.services.best_price_lookup import find_best_alternative_price, _matches_outcome


class BestPriceTests(unittest.IsolatedAsyncioTestCase):
    async def lookup(self, books):
        class Response:
            def raise_for_status(self): pass
            def json(self): return [{'bookmakers': books}]
        class Client:
            async def __aenter__(self): return self
            async def __aexit__(self, *args): pass
            async def get(self, *args, **kwargs): return Response()
        with patch('app.services.best_price_lookup.settings.odds_api_key', 'test'), patch('app.services.best_price_lookup.httpx.AsyncClient', return_value=Client()):
            return await find_best_alternative_price('soccer_epl', 'fixture', '1x2', 'home', 'Home', 'Away', pinnacle_price=1.35)

    def book(self, key, price, age=0):
        return {'key': key, 'title': key, 'markets': [{'key': 'h2h',
            'last_update': (datetime.now(timezone.utc)-timedelta(seconds=age)).isoformat(),
            'outcomes': [{'name': 'Home', 'price': price}]}]}

    async def test_best_fresh_approved_price_and_evidence(self):
        result = await self.lookup([self.book('smarkets', 1.45), self.book('unibet_uk', 1.44),
            self.book('betvictor', 1.43), self.book('onexbet', 2.0), self.book('skybet', 1.9, 900),
            self.book('williamhill', float('nan'))])
        self.assertEqual(result['price'], 1.45)
        self.assertEqual(result['bookmaker_key'], 'smarkets')
        self.assertEqual(len(result['all']), 3)
        self.assertTrue(result['captured_at']); self.assertTrue(result['quote_updated_at'])

    async def test_no_better_quote_falls_back(self):
        self.assertIsNone(await self.lookup([self.book('smarkets', 1.34)]))
        book = self.book('smarkets', 1.45); del book['markets'][0]['last_update']
        self.assertIsNone(await self.lookup([book]))

    def test_exact_handicap_and_total_required(self):
        self.assertFalse(_matches_outcome({'name':'Over','point':3}, 'totals','over','Home','Away',2.5))
        self.assertFalse(_matches_outcome({'name':'Over'}, 'totals','over','Home','Away',2.5))
        self.assertTrue(_matches_outcome({'name':'Away','point':1.25}, 'spreads','away_spread','Home','Away',-1.25))
