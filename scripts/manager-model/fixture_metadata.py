"""Preserve provider venue metadata and apply documented neutral tournament rules."""

COVID_SOURCE = 'https://www.uefa.com/news-media/news/025e-0fb6101cfdbf-8b878372d79d-1000--uefa-competitions-to-resume-in-august/'
FINAL_SOURCE = 'https://www.uefa.com/news-media/news/025e-0fb6101cfdbf-8b878372d79d-1000--uefa-competitions-to-resume-in-august/'


def normalize_venue(fixture):
    flags = [m['values']['neutral'] for m in fixture.get('metadata', [])
             if m.get('type_id') == 35 and 'neutral' in m.get('values', {})]
    if len(set(flags)) > 1 or any(type(v) is not bool for v in flags):
        raise ValueError(f"Invalid neutral metadata for fixture {fixture['id']}")
    raw = flags[0] if flags else fixture.get('provider_neutral_venue', fixture.get('neutral_venue'))
    fixture['provider_neutral_venue'] = raw
    stage = (fixture.get('stage') or {}).get('name')
    european = fixture['league_id'] in (2, 5, 2286)
    if european and stage == 'Final':
        fixture['neutral_venue'] = True
        fixture['neutral_venue_source'] = FINAL_SOURCE
    elif fixture['league_id'] in (2, 5) and '2020-08-10' <= fixture['starting_at'][:10] <= '2020-08-23' and stage in ('Quarter-finals', 'Semi-finals'):
        fixture['neutral_venue'] = True
        fixture['neutral_venue_source'] = COVID_SOURCE
    else:
        # Older provider positives include ordinary home fixtures (e.g. Arsenal–Liverpool 1098).
        # Keep these flags available for review without silently treating them as established facts.
        fixture['neutral_venue'] = False if raw is False else None
        fixture['neutral_venue_source'] = 'provider false' if raw is False else 'unverified; standard home advantage assumed'
