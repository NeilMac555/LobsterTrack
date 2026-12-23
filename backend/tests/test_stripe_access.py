"""Offline Stripe regressions. Use real ORM constraints and no external services."""
import asyncio
from types import SimpleNamespace as Obj
from unittest.mock import AsyncMock, Mock

import pytest
import stripe
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.api import routes, stripe_routes as hooks
from app.models import User, Subscription, MagicLink
from app.services import stripe_reconciler as sync


def page(*rows):
    return Obj(data=list(rows), auto_paging_iter=lambda: iter(rows))


@pytest.fixture
def env(monkeypatch):
    engine = create_engine("sqlite://")
    for model in (User, Subscription, MagicLink):
        model.__table__.create(engine)
    sessions = sessionmaker(bind=engine, autoflush=False)
    monkeypatch.setattr(sync, "SessionLocal", sessions)
    for name, value in dict(stripe_secret_key="test", stripe_price_id="monthly",
                            stripe_annual_price_id="annual").items():
        monkeypatch.setattr(sync.settings, name, value)
    monkeypatch.setattr(stripe, "api_key", None)
    listing = Mock(return_value=page())
    retrieve = Mock(side_effect=RuntimeError("offline"))
    monkeypatch.setattr(stripe.Subscription, "list", listing)
    monkeypatch.setattr(stripe.Subscription, "retrieve", retrieve)
    sender = AsyncMock()
    for module in (hooks, sync):
        monkeypatch.setattr(module, "email_sender", sender)
    with sessions() as db:
        user = User(email="new@example.test", stripe_customer_id="cus_paid")
        sub = Subscription(user=user, stripe_subscription_id="sub_paid", status="active")
        db.add(sub)
        db.commit()
        yield Obj(db=db, user=user, sub=sub, listing=listing, retrieve=retrieve, sender=sender)
    engine.dispose()


def run_sync(env):
    result = asyncio.run(sync.StripeReconciler().reconcile())
    env.db.expire_all()
    return result


@pytest.mark.parametrize("email", ["old@example.test", None])
def test_restore_by_id_without_creating_old_login(env, email):
    env.sub.status = "inactive"
    env.db.add(User(email="old@example.test", stripe_customer_id="cus_empty"))
    env.db.commit()
    paid = Obj(id="sub_paid", created=1, customer=Obj(id="cus_paid", email=email))
    env.listing.side_effect = lambda **kw: page(paid) if kw["price"] == "annual" else page()
    assert run_sync(env)["newly_activated_subs"] == 1
    assert run_sync(env)["already_in_sync"] == 1
    assert env.user.email == "new@example.test"
    assert env.sub.status == "active"
    assert env.db.query(User).count() == 2
    assert env.db.query(Subscription).count() == 1
    env.sender.send_magic_link.assert_not_called()
    env.retrieve.assert_not_called()


def test_customer_replacement_after_email_change(env):
    env.listing.return_value = page(Obj(id="sub_new", created=2,
                                        customer=Obj(id="cus_paid", email="old@example.test")))
    assert not run_sync(env)["errors"]
    assert env.sub.stripe_subscription_id == "sub_new"
    assert env.db.query(User).count() == 1


def test_missing_list_and_failed_lookup_preserve_access(env):
    assert run_sync(env)["errors"]
    assert env.sub.status == "active"
    env.listing.side_effect = [page(), RuntimeError("partial")]
    assert run_sync(env)["errors"]
    env.retrieve.assert_called_once_with("sub_paid")
    assert env.sub.status == "active"


def test_manual_access_and_malformed_deletion(env):
    env.sub.stripe_subscription_id = None
    env.db.commit()
    hooks._handle_subscription_deleted({}, env.db)
    assert not run_sync(env)["demoted"]
    assert env.sub.status == "active"
    env.retrieve.assert_not_called()


def live(env, status):
    env.retrieve.side_effect = None
    env.retrieve.return_value = Obj(id="sub_paid", customer="cus_paid", status=status)


def test_confirmed_cancellation(env):
    live(env, "canceled")
    assert run_sync(env)["demoted"] == 1
    assert env.sub.status == "canceled"


def test_stale_events_and_replacement(env):
    event = dict(id="sub_old", customer="cus_paid", status="past_due",
                 items={"data": [{"price": {"id": "monthly"}}]})
    hooks._handle_subscription_updated(event, env.db)
    assert env.sub.stripe_subscription_id == "sub_paid"
    live(env, "active")
    event["id"] = "sub_paid"
    hooks._handle_subscription_updated(event, env.db)
    hooks._handle_payment_failed({"subscription": "sub_paid"}, env.db)
    hooks._handle_subscription_deleted(event, env.db)
    assert env.sub.status == "active"
    live(env, "canceled")
    env.listing.side_effect = [page(), page(Obj(id="sub_new"))]
    hooks._handle_subscription_deleted(event, env.db)
    assert env.sub.status == "active"
    env.listing.side_effect = None
    hooks._handle_subscription_deleted(event, env.db)
    assert env.sub.status == "canceled"


def test_checkout_uses_subscription_before_email(env):
    env.user.stripe_customer_id = None
    env.db.commit()
    env.retrieve.side_effect = None
    env.retrieve.return_value = stripe.Subscription.construct_from(dict(
        id="sub_paid", customer="cus_paid", status="active",
        items={"data": [{"price": {"id": "monthly"}}]}), None)
    asyncio.run(hooks._handle_checkout_completed(dict(
        subscription="sub_paid", customer="cus_paid", customer_email="old@example.test"), env.db))
    assert env.user.stripe_customer_id == "cus_paid"
    assert env.db.query(User).count() == 1


def test_repair_ignores_empty_duplicate(env, monkeypatch):
    env.user.stripe_customer_id = None
    env.db.delete(env.sub)
    env.db.commit()
    monkeypatch.setattr(stripe.Customer, "list", lambda **kw: page(Obj(id="empty"), Obj(id="paid")))
    paid = Obj(id="sub_new", customer="paid", created=1, status="active", cancel_at_period_end=False)
    env.listing.side_effect = lambda **kw: page(paid) if kw["customer"] == "paid" else page()
    asyncio.run(routes.admin_fix_subscription(routes.ADMIN_PASSWORD, env.user.email, env.db))
    assert env.user.stripe_customer_id == "paid"
    assert env.user.subscription.stripe_subscription_id == "sub_new"


def test_conflicting_customer_does_not_transfer_subscription(env):
    other = User(email="other@example.test", stripe_customer_id="cus_other")
    env.db.add(other)
    env.db.commit()
    env.listing.return_value = page(Obj(id="sub_paid", created=1,
                                        customer=Obj(id="cus_other", email=other.email)))
    assert run_sync(env)["errors"]
    assert env.sub.user_id == env.user.id
    assert env.sub.status == "active"
    assert other.subscription is None
    env.retrieve.assert_not_called()


def test_concurrent_checkout_wins_during_cancellation(env):
    def replace_during_lookup(sid):
        with sync.SessionLocal() as other:
            other.query(Subscription).filter_by(stripe_subscription_id=sid).update(
                {"stripe_subscription_id": "sub_replacement"})
            other.commit()
        return Obj(id=sid, status="canceled", customer="cus_paid")

    env.retrieve.side_effect = replace_during_lookup
    hooks._handle_subscription_deleted({"id": "sub_paid"}, env.db)
    assert env.sub.stripe_subscription_id == "sub_replacement"
    assert env.sub.status == "active"


def test_new_subscriber_created_once(env):
    env.listing.return_value = page(Obj(id="sub_new", created=1,
                                        customer=Obj(id="cus_new", email="NEW2@example.test")))
    live(env, "active")
    assert run_sync(env)["newly_created_users"] == 1
    assert run_sync(env)["already_in_sync"] == 1
    new = env.db.query(User).filter_by(email="new2@example.test").one()
    assert new.subscription.status == "active"
    env.sender.send_magic_link.assert_awaited_once()


def test_review_hold_prevents_both_directions(env, monkeypatch):
    monkeypatch.setattr(sync.settings, "stripe_reconcile_hold_user_ids", f"999, {env.user.id}")
    live(env, "canceled")
    assert run_sync(env)["held_subscriptions"] == 1
    assert env.sub.status == "active"
    env.retrieve.assert_not_called()
    env.sub.status = "inactive"
    env.db.commit()
    env.listing.return_value = page(Obj(id="sub_new", created=2,
                                        customer=Obj(id="cus_paid", email="old@example.test")))
    assert run_sync(env)["held_subscriptions"] == 1
    assert env.sub.status == "inactive"
    assert env.sub.stripe_subscription_id == "sub_paid"
    env.sender.send_admin_notification.assert_not_called()
