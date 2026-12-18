"""Run python -m app.ai_report [days] inside SteamWatch. No customer data is printed."""
import sys
from collections import defaultdict, Counter
from datetime import datetime, timezone, timedelta
import stripe
from sqlalchemy import func
from app.api.ai_referrals import DailyReferral as R
from app.config import get_settings
from app.models.database import SessionLocal


def report(days):
    start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=days-1)
    counts = defaultdict(Counter)
    with SessionLocal() as db:
        for source, landing, stage, n in db.query(R.source, R.landing, R.stage, func.sum(R.hits)).filter(
                R.day >= start.date()).group_by(R.source, R.landing, R.stage):
            counts[source, landing][stage] = n
    stripe.api_key = get_settings().stripe_secret_key
    for session in stripe.checkout.Session.list(created={'gte': int(start.timestamp())}, limit=100).auto_paging_iter():
        meta = session.metadata or {}
        if session.mode != 'subscription' or not meta.get('ai_source'):
            continue
        row = counts[meta['ai_source'], meta.get('ai_landing', 'other')]
        row['checkout'] += 1
        if session.status == 'complete' and session.payment_status == 'paid' and session.amount_total > 0:
            row['paid'] += 1
    print('UTC since', start.date(), '| source landing visits demos checkouts paid')
    for key, row in sorted(counts.items()):
        print(*key, *(row[k] for k in ('visit', 'demo', 'checkout', 'paid')))


if __name__ == '__main__':
    report(int(sys.argv[1]) if len(sys.argv) > 1 else 28)

