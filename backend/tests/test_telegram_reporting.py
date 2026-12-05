import asyncio,unittest
from datetime import datetime,timedelta
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from unittest.mock import patch
from app.models import Base,Match,SteamMove,SyndicateAlert,AlertResult
from app.services.telegram_results import alert_moves
from app.services.results_fetcher import ResultsFetcher
from app.api.routes import get_telegram_results,get_syndicate_moves,get_steam_moves

class TelegramReportingTests(unittest.TestCase):
 def setUp(self):
  self.engine=create_engine('sqlite://');Base.metadata.create_all(self.engine);self.db=Session(self.engine)
  self.now=datetime.utcnow()
 def tearDown(self):self.db.close();self.engine.dispose()
 def add(self,id,outcome='home',price=1.91,score=(2,0),sent=True):
  self.db.add(Match(id=id,sport_key='soccer_epl',league_name='EPL',home_team='Home '+id,away_team='Away '+id,commence_time=self.now-timedelta(hours=5)))
  if sent:self.db.add(SyndicateAlert(match_id=id,market='1x2',outcome=outcome,odds_at_alert=price,movement_percent=4,alerted_at=self.now-timedelta(hours=6)))
  if score is not None:self.db.add(AlertResult(match_id=id,home_score=score[0],away_score=score[1]))
  self.db.commit()
 def test_sent_price_draws_pending_and_no_phantom_bets(self):
  self.add('win');self.add('draw','draw',3.5,(1,1));self.add('loss',score=(0,1));self.add('pending',score=None);self.add('unsent',sent=False)
  report=asyncio.run(get_telegram_results(db=self.db,league=None,limit=1,days=None))
  self.assertEqual(report.total_alerts,4);self.assertEqual(report.pending_alerts,1)
  self.assertEqual(report.total_moves,3);self.assertEqual(report.total_wins,2)
  self.assertAlmostEqual(report.profit_units,2.41);self.assertEqual(len(report.moves),1)
  self.assertEqual(report.source,'telegram')
  self.assertEqual(report.profit_history[-1].settled_alerts,3)
  self.assertAlmostEqual(report.profit_history[-1].profit_units,report.profit_units)
  stats=asyncio.run(get_steam_moves(db=self.db));self.assertEqual(stats.total_moves,4)
 def test_missing_results_not_losses_and_filter(self):
  self.add('pending',score=None)
  self.assertEqual(alert_moves(self.db,league='other'),[])
  self.assertEqual(alert_moves(self.db,until=self.now-timedelta(days=1)),[])
  report=asyncio.run(get_telegram_results(db=self.db,league=None,limit=200,days=None))
  self.assertEqual(report.total_moves,0);self.assertEqual(report.profit_units,0)
  self.assertEqual(report.profit_history,[])
 def test_telegram_only_fixture_gets_settled(self):
  self.add('telegram_only',score=None)
  class FakeResponse:
   def raise_for_status(self):pass
   def json(self):return [{'id':'telegram_only','completed':True,'home_team':'Home telegram_only','away_team':'Away telegram_only','scores':[{'name':'Home telegram_only','score':'2'},{'name':'Away telegram_only','score':'1'}]}]
  class Client:
   async def __aenter__(self):return self
   async def __aexit__(self,*args):pass
   async def get(self,*args,**kwargs):return FakeResponse()
  with patch('app.services.results_fetcher.SessionLocal',lambda:Session(self.engine)),patch('app.services.results_fetcher.httpx.AsyncClient',return_value=Client()):
   asyncio.run(ResultsFetcher().update_steam_move_results())
  self.assertTrue(alert_moves(self.db)[0].won)
  self.assertEqual(self.db.query(SteamMove).count(),0)
 def test_recent_final_settles_but_live_score_does_not(self):
  self.add('recent_final',score=None);self.add('still_live',score=None)
  for name in ['recent_final','still_live']:
   self.db.get(Match,name).commence_time=self.now-timedelta(minutes=115)
  self.db.commit()
  class FakeResponse:
   def raise_for_status(self):pass
   def json(self):return [dict(id=name,completed=name=='recent_final',home_team='Home '+name,away_team='Away '+name,scores=[{'name':'Home '+name,'score':'2'},{'name':'Away '+name,'score':'1'}]) for name in ['recent_final','still_live']]
  class Client:
   async def __aenter__(self):return self
   async def __aexit__(self,*args):pass
   async def get(self,*args,**kwargs):return FakeResponse()
  with patch('app.services.results_fetcher.SessionLocal',lambda:Session(self.engine)),patch('app.services.results_fetcher.httpx.AsyncClient',return_value=Client()):
   asyncio.run(ResultsFetcher().update_steam_move_results())
  rows={m.match_id:m for m in alert_moves(self.db)}
  self.assertTrue(rows['recent_final'].won)
  self.assertFalse(rows['still_live'].result_updated)

 def test_homepage_only_sent_and_freezes_price(self):
  self.add('upcoming')
  self.db.get(Match,'upcoming').commence_time=self.now+timedelta(hours=2);self.db.commit()
  moves=get_syndicate_moves(db=self.db,limit=20)
  self.assertEqual(len(moves),1);self.assertEqual(moves[0].current_odds,1.91)

 def test_best_price_changes_profit_not_signal_or_history(self):
  from app.models import AlertPrice
  self.add('best',price=1.35);self.add('legacy',price=1.91)
  alert=self.db.query(SyndicateAlert).filter_by(match_id='best').one()
  self.db.add(AlertPrice(alert_id=alert.id,odds=1.45,bookmaker='Smarkets',bookmaker_key='smarkets',basis='best_observed_gross'))
  self.db.commit()
  report=asyncio.run(get_telegram_results(db=self.db,league=None,limit=200,days=None))
  self.assertAlmostEqual(report.profit_units,1.36)
  best=next(m for m in report.moves if m.match_id=='best')
  self.assertEqual(best.current_odds,1.45);self.assertEqual(best.pinnacle_odds,1.35)
  self.assertEqual(best.tracked_bookmaker,'Smarkets');self.assertEqual(best.movement_percent,4)
  self.assertEqual(next(m for m in report.moves if m.match_id=='legacy').current_odds,1.91)
  self.assertAlmostEqual(report.profit_history[-1].profit_units,1.36)

 def test_send_persists_price_once(self):
  from app.models import AlertPrice
  from app.services.syndicate_alerter import SyndicateAlerter
  from unittest.mock import AsyncMock, Mock
  from types import SimpleNamespace
  self.add('future',sent=False,score=None)
  match=self.db.get(Match,'future'); match.commence_time=datetime.utcnow()+timedelta(minutes=45); self.db.commit(); stamp=self.now.isoformat()+'+00:00'
  quote=dict(price=1.45,bookmaker='Smarkets',bookmaker_key='smarkets',captured_at=stamp,quote_updated_at=stamp,all=[])
  async def send():
   return await SyndicateAlerter()._send_alert_if_new(self.db,match,'1x2','home','H','Home',1.6,1.35,4,60)
  with patch('app.services.best_price_lookup.find_best_alternative_price',new=AsyncMock(return_value=quote)), patch('app.services.syndicate_alerter.telegram_notifier.send_syndicate_alert',new=AsyncMock(return_value=True)), patch.dict('sys.modules', {'app.services.tweet_generator': SimpleNamespace(post_late_steam_tweet=Mock())}):
   self.assertTrue(asyncio.run(send())); self.db.commit()
   self.assertFalse(asyncio.run(send()))
  from app.models import AlertStake
  self.assertEqual(self.db.query(AlertStake).count(),1)
  self.assertEqual(self.db.query(AlertStake).one().units,2)
  self.assertEqual(self.db.query(AlertPrice).count(),1)
  self.assertEqual(self.db.query(AlertPrice).one().odds,1.45)
  self.assertEqual(self.db.query(SyndicateAlert).one().odds_at_alert,1.35)

 def test_weighted_stakes_roi_losses_and_frozen_history(self):
  from app.models import AlertStake
  self.add('two_win',price=2.5);self.add('two_loss',score=(0,1));self.add('old',price=2)
  for name in ['two_win','two_loss']:
   alert=self.db.query(SyndicateAlert).filter_by(match_id=name).one()
   self.db.add(AlertStake(alert_id=alert.id,units=2,minutes_to_kickoff=45,rule='test'))
  self.db.commit()
  report=asyncio.run(get_telegram_results(db=self.db,league=None,limit=200,days=None))
  self.assertEqual(report.total_staked_units,5)
  self.assertEqual(report.profit_units,2)
  self.assertEqual(report.roi_percent,40)
  self.assertEqual(report.profit_history[-1].profit_units,2)
  self.assertEqual(next(m for m in report.moves if m.match_id=='old').stake_units,1)
  self.db.get(Match,'two_win').commence_time+=timedelta(days=1);self.db.commit()
  self.assertEqual(next(m for m in alert_moves(self.db) if m.match_id=='two_win').stake_units,2)

 def test_stake_boundaries(self):
  from app.services.syndicate_alerter import stake_for_minutes
  for minutes,expected in [(29.999,1),(30,2),(45,2),(59.999,2),(60,1),(120,1),(-1,1)]:
   self.assertEqual(stake_for_minutes(minutes),expected)
