from unittest.mock import patch
from types import SimpleNamespace
import pytest
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from app.api.ai_referrals import DailyReferral, Visit, Entry, record
from app.api.stripe_routes import _create_session_for_affiliate


def test_only_aggregate_categories():
    with pytest.raises(ValidationError):
        Visit(source='chatgpt', landing='/auth/verify?token=example', stage='visit')
    engine = create_engine('sqlite://')
    DailyReferral.__table__.create(engine)
    with Session(engine) as db:
        for stage in ['visit', 'visit', 'demo']:
            record(Visit(source='chatgpt', landing='closing-lines', stage=stage), db)
        assert {r.stage: r.hits for r in db.query(DailyReferral)} == {'visit': 2, 'demo': 1}


def test_ai_and_affiliate_share_metadata_without_losing_discount():
    with patch('stripe.checkout.Session.create') as checkout, patch(
        'stripe.PromotionCode.list', return_value=SimpleNamespace(data=[SimpleNamespace(id='promo_test')])
    ):
        _create_session_for_affiliate({'allow_promotion_codes': True}, 'partner',
                                      Entry(source='claude', landing='pro/demo'))
        args = checkout.call_args.kwargs
        assert args['discounts'] == [{'promotion_code': 'promo_test'}]
        assert args['metadata'] == args['subscription_data']['metadata'] == {
            'ai_source': 'claude', 'ai_landing': 'pro/demo', 'affiliate': 'partner'}
        _create_session_for_affiliate({'allow_promotion_codes': True}, None)
        assert checkout.call_args.kwargs == {'allow_promotion_codes': True}

