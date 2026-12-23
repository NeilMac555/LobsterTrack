"""Shared ownership and downgrade rules for Stripe-backed Pro accounts."""

import stripe
import structlog

from app.config import get_settings
from app.models import Subscription, User

logger = structlog.get_logger()


def resolve_owner(db, subscription_id, customer_id, email):
    """Use email only for first linkage. Never transfer an existing entitlement."""
    if not subscription_id or not customer_id:
        raise ValueError("Missing Stripe identity")
    linked = db.query(Subscription).filter_by(stripe_subscription_id=subscription_id).first()
    customer = db.query(User).filter_by(stripe_customer_id=customer_id).first()
    if linked:
        if customer and customer.id != linked.user_id:
            raise ValueError("Conflicting Stripe subscription and customer owners")
        # A previous checkout may have left a different customer on this
        # user. Keep the exact subscription owner, never reassign portal access.
        return linked.user
    if customer:
        return customer
    user = db.query(User).filter_by(email=email).first() if email else None
    if user and (user.stripe_customer_id or
                 (user.subscription and user.subscription.stripe_subscription_id)):
        raise ValueError("Email matches a different Stripe identity")
    return user


def confirm_downgrade(db, sub, event_customer=None):
    """Check live state before revoking. Leave uncertain cases for reconciliation."""
    settings = get_settings()
    sid = sub.stripe_subscription_id
    if not sid or not settings.stripe_secret_key or not settings.stripe_price_id:
        return False
    stripe.api_key = settings.stripe_secret_key
    live = stripe.Subscription.retrieve(sid)
    customer = live.customer
    if (live.id != sid or not customer or (event_customer and event_customer != customer)
            or sub.user.stripe_customer_id not in (None, customer)):
        logger.warning("Stripe downgrade skipped: identity mismatch", subscription_id=sid)
        return False
    if live.status not in {"canceled", "past_due", "unpaid", "incomplete_expired", "paused"}:
        return False

    # A replacement may already be paid, even before its webhook arrives.
    for price in settings.stripe_pro_price_ids:
        if stripe.Subscription.list(customer=customer, price=price, status="active", limit=1).data:
            return False

    # A checkout or reconciliation may have committed during the Stripe calls.
    changed = db.query(Subscription).filter_by(
        id=sub.id, stripe_subscription_id=sid, status=sub.status, updated_at=sub.updated_at
    ).update({"status": live.status}, synchronize_session=False)
    db.commit()
    return bool(changed)
