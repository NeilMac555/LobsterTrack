import json
import runpy
import unittest
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MODEL = ROOT / 'scripts/manager-model'
helpers = runpy.run_path(str(MODEL / 'entry_baselines.py'))
EntryBaselines = helpers['EntryBaselines']
check_overlaps = helpers['check_coach_overlaps']
recalculate_award = helpers['recalculate_award']
normalize_venue = runpy.run_path(str(MODEL / 'fixture_metadata.py'))['normalize_venue']


def season(year, teams):
    return {'league_id': 8, 'name': f'{year}/{year+1}', 'fixtures': [
        {'starting_at': f'{year}-08-01 12:00:00', 'participants': [{'id': tid} for tid in teams]}
    ]}


class EntryTests(unittest.TestCase):
    def test_new_and_returning_promoted_clubs_receive_identical_prior(self):
        ratings = {}
        model = EntryBaselines([season(2020, [1, 2]), season(2021, [1, 3]),
                                season(2022, [1, 2, 4])], ratings, '2022-12-01')
        model.advance('2020-08-01 12:00:00')
        ratings.update({1: 1700, 2: 1300})
        model.advance('2021-08-01 12:00:00')
        self.assertAlmostEqual(ratings[3], 1370)
        ratings[2] = 900  # Dormant club's stale rating must not determine its return.
        model.advance('2022-08-01 12:00:00')
        self.assertEqual(ratings[2], ratings[4])
        self.assertNotEqual(ratings[2], 1500)
        self.assertEqual([a['team_id'] for a in model.adjustments if a['reason']=='domestic_entry'], [3, 2, 4])

    def test_boundaries_and_prior_assignment_are_idempotent(self):
        ratings = {}
        model = EntryBaselines([season(2020, [1, 2]), season(2021, [1, 3])], ratings, '2022-12-01')
        model.advance('2020-08-01 12:00:00')
        ratings[1] = 1700
        model.advance('2021-06-30 23:59:59')
        self.assertEqual(ratings[1], 1700)
        self.assertNotIn(3, ratings)
        model.advance('2021-07-01 00:00:00')
        self.assertEqual(ratings[1], 1680)
        model.advance('2021-07-01 00:00:00')
        self.assertEqual(ratings[1], 1680)
        model.prepare(99, 5, '2021-07-01 00:00:00')
        self.assertEqual(ratings[99], 1470)  # Pool mean 1590 minus UEL 120.
        ratings[99] = 1800
        model.prepare(99, 5, '2022-06-30 00:00:00')
        self.assertEqual(ratings[99], 1800)
        model.prepare(99, 5, '2022-07-01 00:00:00')
        self.assertEqual(ratings[99], 1470)

    def test_all_external_tiers_start_and_return_below_pool(self):
        for league, offset in {2: -40, 5: -120, 2286: -200}.items():
            ratings = {}
            model = EntryBaselines([season(2020, [1, 2])], ratings, '2022-12-01')
            model.advance('2020-08-01 12:00:00')
            ratings.update({1: 1700, 2: 1500})
            model.prepare(99, league, '2020-08-02 12:00:00')
            self.assertEqual(ratings[99], 1600 + offset)
            ratings[99] = 1900
            model.prepare(99, league, '2021-08-02 12:00:00')
            self.assertEqual(ratings[99], 1600 + offset)
            self.assertEqual(len([a for a in model.adjustments if a['team_id']==99]), 2)

    def test_award_uses_replayed_strengths_instead_of_frozen_gap(self):
        award = {'team_id': 1, 'field': [1, 2, 3], 'base': 80, 'elo_gap': -999,
                 'half_bonus': 999, 'precompetition_elo': 999}
        result = recalculate_award(award, {1: 1700, 2: 1600, 3: 1550}, Counter(), {2:'Rival'})
        self.assertEqual(result['elo_gap'], 100)
        self.assertEqual(result['half_bonus'], 20)
        self.assertEqual(result['precompetition_elo'], 1700)
        self.assertEqual(award['half_bonus'], 999)

    def test_overlap_guard_rejects_seven_days_and_allows_eight(self):
        entries = [{'date':'2023-08-01','team_id':1,'fixture_id':1},
                   {'date':'2023-08-08','team_id':2,'fixture_id':2}]
        with self.assertRaisesRegex(AssertionError, 'cross-club overlap'):
            check_overlaps({1:entries})
        entries[1]['date'] = '2023-08-09'
        check_overlaps({1:entries})

    def test_full_published_assignment_audit_has_no_cross_club_overlaps(self):
        data = json.loads((ROOT/'backend/app/data/manager-ratings.json').read_text(encoding='utf-8'))
        audit = json.loads((ROOT/'backend/app/data/manager-assignments.json').read_text(encoding='utf-8'))
        self.assertEqual(audit['as_of'], data['as_of'])
        logs = defaultdict(list)
        for coach, team, date, fixture in audit['assignments']:
            logs[coach].append({'team_id':team, 'date':date, 'fixture_id':fixture})
        check_overlaps(logs)
        restored = {c['fixture_id'] for c in data['fixture_corrections'] if c.get('state_id')==5}
        self.assertEqual(len(restored), 19)
        self.assertTrue(restored.issubset({e[3] for e in audit['assignments']}))
        self.assertFalse(any(e['team_id']==377 and e['date']>='2023-07-01' for e in logs[19960388]))
        for row in data['rows']:
            self.assertEqual(row['matches'], len(logs[row['id']]))

    def test_final_and_suspicious_provider_venue_flag(self):
        fixture = {'id':1,'league_id':2,'starting_at':'2024-06-01', 'stage':{'name':'Final'}}
        normalize_venue(fixture)
        self.assertIs(fixture['neutral_venue'], True)
        home = {'id':1098,'league_id':8,'starting_at':'2015-08-24',
                'metadata':[{'type_id':35,'values':{'neutral':True}}]}
        normalize_venue(home)
        self.assertIs(home['provider_neutral_venue'], True)
        self.assertIsNone(home['neutral_venue'])


if __name__ == '__main__':
    unittest.main()
