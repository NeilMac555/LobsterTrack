import re
import stripe
import structlog
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Request
from typing import Literal
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.database import get_db
from app.models.user import User
from app.models.subscription import Subscription
from app.api.deps import require_user
from app.api.ai_referrals import Entry
from app.services.email_sender import email_sender


class PublicCheckoutRequest(BaseModel):
    email: EmailStr
    manager_ratings: bool = False
    plan: Literal["monthly", "annual"] = "monthly"
    ref: str | None = None
    ai: Entry | None = None


class CheckoutRequest(BaseModel):
    plan: Literal["monthly", "annual"] = "monthly"
    ref: str | None = None
    ai: Entry | None = None


_AFFILIATE_REF = re.compile(r"^[a-z0-9][a-z0-9_-]{1,31}$")


def _clean_ref(ref: str | None) -> str | None:
    """An affiliate name from a ?ref= link, or None if it isn't a plain slug."""
    if not ref:
        return None
    ref = ref.strip().lower()
    return ref if _AFFILIATE_REF.match(ref) else None


def _create_session_for_affiliate(session_kwargs: dict, ref: str | None, ai: Entry | None = None):
    """
    Create the checkout session, tagged to an affiliate when there is one.

    The affiliate's name is stored on the session and on the subscription
    (metadata key `affiliate`), so their sales can be listed in Stripe.
    If an active Stripe promotion code with the same name exists, it is
    applied automatically; Stripe does not allow that together with the
    "add promotion code" box, so the box is dropped for that checkout.
    Anything going wrong with the affiliate part falls back to a normal
    checkout: an affiliate link must never stop someone paying.
    """
    if ai:
        attribution = {"ai_source": ai.source, "ai_landing": ai.landing}
        session_kwargs = {**session_kwargs, "metadata": attribution, "subscription_data": {"metadata": attribution}}
    ref = _clean_ref(ref)
    if not ref:
        return stripe.checkout.Session.create(**session_kwargs)

    tagged = dict(session_kwargs)
    tagged["metadata"] = {**session_kwargs.get("metadata", {}), "affiliate": ref}
    tagged["subscription_data"] = {"metadata": tagged["metadata"]}
    try:
        codes = stripe.PromotionCode.list(code=ref.upper(), active=True, limit=1).data
        if codes:
            with_code = dict(tagged)
            with_code.pop("allow_promotion_codes", None)
            with_code["discounts"] = [{"promotion_code": codes[0].id}]
            try:
                return stripe.checkout.Session.create(**with_code)
            except stripe.InvalidRequestError as e:
                # e.g. the code is for another product or this customer has used it
                logger.warning("affiliate promo code not applied", ref=ref, error=str(e))
        return stripe.checkout.Session.create(**tagged)
    except Exception as e:
        logger.warning("affiliate tagging failed, plain checkout", ref=ref, error=str(e))
        return stripe.checkout.Session.create(**session_kwargs)


def _price_for_plan(plan: str) -> str:
    if plan == "annual":
        if not settings.stripe_annual_price_id:
            raise HTTPException(status_code=400, detail="The yearly plan is not available right now.")
        return settings.stripe_annual_price_id
    return settings.stripe_price_id

logger = structlog.get_logger()
settings = get_settings()

stripe_router = APIRouter()


def _get_stripe():
    if not settings.stripe_secret_key:
        raise HTTPException(status_code=503, detail="Stripe not configured")
    stripe.api_key = settings.stripe_secret_key


@stripe_router.post("/create-checkout-session")
async def create_checkout_session(
    body: CheckoutRequest | None = None,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
):
    _get_stripe()
    price_id = _price_for_plan(body.plan if body else "monthly")

    # Create Stripe customer if needed
    if not user.stripe_customer_id:
        customer = stripe.Customer.create(email=user.email)
        user.stripe_customer_id = customer.id
        db.commit()

    session = _create_session_for_affiliate(dict(
        customer=user.stripe_customer_id,
        mode="subscription",
        line_items=[{"price": price_id, "quantity": 1}],
        success_url=f"{settings.frontend_url}/tools/match-predictor?checkout=success",
        cancel_url=f"{settings.frontend_url}/tools/match-predictor?checkout=cancel",
        allow_promotion_codes=True,
    ), body.ref if body else None, body.ai if body else None)

    return {"checkout_url": session.url}


@stripe_router.post("/create-public-checkout-session")
async def create_public_checkout_session(
    body: PublicCheckoutRequest, db: Session = Depends(get_db)
):
    """
    Unauthenticated checkout. Anyone can subscribe from the marketing
    site without signing up first — the webhook auto-creates their
    account on successful payment and emails a magic link.

    If the email already belongs to a user with an active subscription,
    bounce them to the sign-in flow instead (prevents double-billing).
    """
    _get_stripe()
    price_id = _price_for_plan(body.plan)

    email = body.email.lower().strip()

    existing = db.query(User).filter(User.email == email).first()
    if existing and existing.subscription and existing.subscription.status == "active":
        raise HTTPException(
            status_code=409,
            detail="You already have an active subscription. Please sign in instead.",
        )

    # Reuse the existing Stripe customer if we have one, otherwise let
    # Stripe create one keyed on this email via customer_email.
    customer_id = existing.stripe_customer_id if existing else None

    session_kwargs = dict(
        mode="subscription",
        line_items=[{"price": price_id, "quantity": 1}],
        success_url=f"{settings.frontend_url}/tools/match-predictor?checkout=success",
        cancel_url=f"{settings.frontend_url}/?checkout=cancel",
        allow_promotion_codes=True,
    )
    if body.manager_ratings:
        session_kwargs["success_url"] = f"{settings.frontend_url}/tools/manager-ratings?checkout=success"
        session_kwargs["cancel_url"] = f"{settings.frontend_url}/tools/manager-ratings?checkout=cancel"
    if customer_id:
        session_kwargs["customer"] = customer_id
    else:
        session_kwargs["customer_email"] = email

    session = _create_session_for_affiliate(session_kwargs, body.ref, body.ai)
    return {"checkout_url": session.url}


@stripe_router.get("/plans")
async def list_plans():
    """Which plans the site can sell. The Pro page hides the yearly
    option until a yearly price has been configured."""
    return {
        "monthly": bool(settings.stripe_price_id),
        "annual": bool(settings.stripe_price_id and settings.stripe_annual_price_id),
    }


@stripe_router.post("/create-portal-session")
async def create_portal_session(user: User = Depends(require_user), db: Session = Depends(get_db)):
    _get_stripe()

    if not user.stripe_customer_id:
        raise HTTPException(status_code=400, detail="No subscription found")

    session = stripe.billing_portal.Session.create(
        customer=user.stripe_customer_id,
        return_url=f"{settings.frontend_url}/tools/match-predictor",
    )

    return {"portal_url": session.url}


@stripe_router.post("/webhook")
async def stripe_webhook(request: Request, db: Session = Depends(get_db)):
    if not settings.stripe_webhook_secret:
        raise HTTPException(status_code=503, detail="Webhook not configured")

    payload = await request.body()
    sig_header = request.headers.get("stripe-signature")

    # Count every inbound hit so the admin health panel can show 'Stripe
    # is reaching us at all' regardless of whether the signature validates.
    try:
        from app.services.scheduler import odds_scheduler
        odds_scheduler._webhook_hit_count = getattr(odds_scheduler, "_webhook_hit_count", 0) + 1
        odds_scheduler._webhook_last_hit_at = datetime.utcnow()
    except Exception:
        pass

    try:
        stripe.api_key = settings.stripe_secret_key
        event = stripe.Webhook.construct_event(payload, sig_header, settings.stripe_webhook_secret)
    except ValueError as e:
        logger.error("Stripe webhook: invalid payload", error=str(e))
        try:
            from app.services.scheduler import odds_scheduler
            odds_scheduler._record_error("stripe_webhook", f"Invalid payload: {e}")
        except Exception:
            pass
        raise HTTPException(status_code=400, detail="Invalid payload")
    except Exception as e:
        # Signature mismatch is the #1 cause of 'no customers getting emails'.
        # Log it loudly and pipe into recent_errors so /admin/fetcher-health
        # makes it obvious without having to read Railway logs.
        logger.error(
            "Stripe webhook: invalid signature",
            sig_header_prefix=(sig_header or "")[:20] + "...",
            secret_prefix=(settings.stripe_webhook_secret or "")[:10] + "...",
            error=str(e),
        )
        try:
            from app.services.scheduler import odds_scheduler
            odds_scheduler._record_error(
                "stripe_webhook",
                f"Invalid signature — STRIPE_WEBHOOK_SECRET on Railway doesn't "
                f"match the endpoint's signing secret in Stripe Dashboard. {e}"
            )
        except Exception:
            pass
        raise HTTPException(status_code=400, detail="Invalid signature")

    # NOTE: Stripe SDK's StripeObject has __getattr__ but no .get() method,
    # so calling `.get("id")` on it raises AttributeError. We re-parse the
    # raw payload into plain dicts so every `.get()` in the handlers below
    # works as Python dicts — and so do nested .get() chains. Signature
    # validation already ran above on the original payload.
    import json as _json
    event_dict = _json.loads(payload)
    event_type = event_dict["type"]
    data = event_dict["data"]["object"]

    try:
        if event_type == "checkout.session.completed":
            await _handle_checkout_completed(data, db)
        elif event_type in ("customer.subscription.created", "customer.subscription.updated"):
            _handle_subscription_updated(data, db)
        elif event_type == "customer.subscription.deleted":
            _handle_subscription_deleted(data, db)
        elif event_type == "invoice.payment_failed":
            _handle_payment_failed(data, db)
    except Exception as e:
        import traceback as _tb
        tb_text = _tb.format_exc()
        err_cls = type(e).__name__
        err_msg = str(e) or repr(e)
        logger.error(
            "Webhook handler error",
            event_type=event_type,
            error_class=err_cls,
            error=err_msg,
            traceback=tb_text,
        )
        # Push into the scheduler's recent_errors so /admin/fetcher-health
        # surfaces the EXACT exception class + message + file:line that blew
        # up. That 'get' in {"detail":"get"} hides the real story.
        try:
            from app.services.scheduler import odds_scheduler
            # Grab the deepest traceback frame for a compact 'where'.
            tb_last = tb_text.strip().splitlines()[-3:] if tb_text else []
            odds_scheduler._record_error(
                "stripe_webhook",
                f"{event_type} -> {err_cls}: {err_msg} | {' | '.join(tb_last)}",
            )
        except Exception:
            pass

        # URGENT: a payment-related webhook blew up. Alert Neil immediately
        # with the full traceback so he can debug + force-activate manually.
        try:
            # `data` is a Stripe object that .get()s like a dict. Be defensive
            # in case e was itself raised BY a .get() call on something weird.
            try:
                details = data.get("customer_details") or {}
                checkout_email = details.get("email") if hasattr(details, "get") else None
                customer_email = (
                    checkout_email
                    or data.get("customer_email")
                    or data.get("receipt_email")
                    or "(unknown)"
                )
                customer_id = data.get("customer")
            except Exception:
                customer_email = "(unknown — data introspection failed)"
                customer_id = "(unknown)"

            await email_sender.send_admin_notification(
                "URGENT: Stripe webhook handler failed",
                f"Event type: {event_type}\n"
                f"Customer email: {customer_email}\n"
                f"Customer ID: {customer_id}\n"
                f"Error class: {err_cls}\n"
                f"Error message: {err_msg}\n\n"
                f"Traceback:\n{tb_text}\n\n"
                f"Action needed: check Stripe dashboard and run force-activate "
                f"if the payment went through.",
            )
        except Exception:
            pass
        # Return 200 so Stripe stops hammering us with retries while we
        # debug the underlying cause — we've already logged, alerted, and
        # recorded. Force-activate endpoint is the manual recovery path.
        return {"status": "error_logged", "error_class": err_cls}

    return {"status": "ok"}


async def _handle_checkout_completed(session_data: dict, db: Session):
    customer_id = session_data.get("customer")
    subscription_id = session_data.get("subscription")

    if not customer_id:
        logger.error(
            "Checkout event has no customer — cannot activate",
            session_id=session_data.get("id"),
        )
        await email_sender.send_admin_notification(
            "URGENT: Payment with no customer_id",
            f"A checkout.session.completed event arrived with no customer_id.\n"
            f"Session ID: {session_data.get('id')}\n"
            f"Email from session: {(session_data.get('customer_details') or {}).get('email')}\n\n"
            f"Check Stripe dashboard and activate the user manually.",
        )
        return

    if not subscription_id:
        # Some Stripe event orderings deliver checkout.session.completed
        # before the subscription is attached. Don't bail — we'll still
        # create the user/sub row and let customer.subscription.created
        # fill in the stripe_subscription_id when it arrives.
        logger.warning(
            "Checkout completed without subscription_id — will activate "
            "optimistically and wait for subscription event",
            session_id=session_data.get("id"),
            customer_id=customer_id,
        )

    user = db.query(User).filter(User.stripe_customer_id == customer_id).first()

    # Fallback 1: look up by email from the checkout session.
    # `(... or {})` rather than `... , {}` — Stripe sometimes sends
    # `customer_details: null` (key present, value null) and `.get(key, {})`
    # would return None there, then `.get('email')` would throw on None.
    checkout_email = (
        (session_data.get("customer_details") or {}).get("email")
        or session_data.get("customer_email")
    )

    if not user and checkout_email:
        user = db.query(User).filter(User.email == checkout_email).first()
        if user:
            user.stripe_customer_id = customer_id
            logger.info(
                "Linked Stripe customer via email fallback",
                email=checkout_email,
                customer_id=customer_id,
            )

    # Fallback 2: no user at all — they paid via a Stripe Payment Link
    # before signing up on the site. Auto-create the account so Pro access
    # activates immediately, and send them a magic link to log in.
    if not user and checkout_email:
        user = User(email=checkout_email, stripe_customer_id=customer_id)
        db.add(user)
        db.commit()
        db.refresh(user)
        logger.info(
            "Auto-created user from Stripe checkout",
            email=checkout_email,
            user_id=user.id,
        )

        # Send a magic link so they can sign in immediately.
        try:
            import secrets
            from datetime import timedelta
            from app.models.magic_link import MagicLink

            token = secrets.token_urlsafe(32)
            link = MagicLink(
                email=user.email,
                token=token,
                expires_at=datetime.utcnow() + timedelta(minutes=settings.magic_link_expiry_minutes),
            )
            db.add(link)
            db.commit()
            sent = await email_sender.send_magic_link(user.email, token)
            if not sent:
                # Email failed — Neil needs to know so he can reach out manually.
                await email_sender.send_admin_notification(
                    "Magic link failed after payment",
                    f"Paid customer auto-created but sign-in email did NOT send.\n"
                    f"Email: {user.email}\n"
                    f"User ID: #{user.id}\n\n"
                    f"Action: email them directly from neilmac@bookieinsiders.io. "
                    f"They have Pro access; they just need to receive a sign-in link.",
                )
        except Exception as e:
            logger.warning("Failed to send post-checkout magic link", error=str(e))
            try:
                await email_sender.send_admin_notification(
                    "Magic link crashed after payment",
                    f"Paid customer auto-created but sign-in flow crashed.\n"
                    f"Email: {user.email}\n"
                    f"User ID: #{user.id}\n"
                    f"Error: {e}\n\n"
                    f"Action: email them directly so they know their account is live.",
                )
            except Exception:
                pass

    if not user:
        logger.warning(
            "Checkout completed with no customer email — cannot activate",
            customer_id=customer_id,
        )
        await email_sender.send_admin_notification(
            "URGENT: Payment with no email — cannot activate",
            f"A Stripe checkout completed but we have no email to identify the customer.\n"
            f"Customer ID: {customer_id}\n"
            f"Subscription ID: {subscription_id}\n\n"
            f"Action: look up this customer in Stripe, find their email, and run "
            f"force-activate manually:\n"
            f"https://www.steamwatch.io/api/admin/force-activate?password=<ADMIN_PW>&email=<THEIR_EMAIL>",
        )
        return

    sub = db.query(Subscription).filter(Subscription.user_id == user.id).first()
    was_new = sub is None
    if not sub:
        sub = Subscription(user_id=user.id)
        db.add(sub)

    # Only overwrite stripe_subscription_id if we actually have one —
    # otherwise leave whatever's there so a later subscription event can fill it.
    if subscription_id:
        sub.stripe_subscription_id = subscription_id
    sub.status = "active"

    # Try to get subscription details from Stripe for period info
    if subscription_id:
        try:
            stripe.api_key = settings.stripe_secret_key
            stripe_sub = stripe.Subscription.retrieve(subscription_id)
            period_end = getattr(stripe_sub, "current_period_end", None)
            if period_end:
                sub.current_period_end = datetime.utcfromtimestamp(period_end)
            sub.cancel_at_period_end = getattr(stripe_sub, "cancel_at_period_end", False)
        except Exception as e:
            logger.warning("Could not fetch subscription details", error=str(e))

    db.commit()

    logger.info("Subscription activated", user_id=user.id, subscription_id=subscription_id)

    # Send welcome email to new subscriber
    if was_new:
        welcome_sent = False
        try:
            welcome_sent = await email_sender.send_welcome_pro(user.email)
        except Exception as e:
            logger.warning("Failed to send welcome email", error=str(e))
        if not welcome_sent:
            try:
                await email_sender.send_admin_notification(
                    "Welcome email failed for new Pro subscriber",
                    f"Payment succeeded and Pro is active, but the welcome "
                    f"email did NOT send.\n"
                    f"Email: {user.email}\n"
                    f"User ID: #{user.id}\n\n"
                    f"Action: reach out personally from neilmac@bookieinsiders.io.",
                )
            except Exception:
                pass

    # Notify Neil via private email (never public)
    try:
        await email_sender.send_admin_notification(
            "New Pro Subscriber",
            f"New Pro subscriber: {user.email}\nUser ID: #{user.id}"
        )
    except Exception:
        pass  # Don't fail the webhook over a notification


def _is_steamwatch_pro_subscription(sub_data: dict) -> bool:
    """
    Stripe fires subscription events for every product in the account
    (Ghost, WooCommerce, etc). Only events on the SteamWatch Pro price
    should touch our Pro DB rows.
    """
    if not settings.stripe_price_id:
        # Without a configured price we can't filter — refuse to act so
        # we don't accidentally cross-activate.
        return False
    items = (sub_data.get("items") or {}).get("data") or []
    for item in items:
        price = (item.get("price") or {}).get("id")
        if price in settings.stripe_pro_price_ids:
            return True
    return False


def _handle_subscription_updated(sub_data: dict, db: Session):
    if not _is_steamwatch_pro_subscription(sub_data):
        # Not a SteamWatch Pro sub — ignore (likely Ghost / WooCommerce).
        return

    subscription_id = sub_data.get("id")
    customer_id = sub_data.get("customer")

    sub = db.query(Subscription).filter(Subscription.stripe_subscription_id == subscription_id).first()

    # If we don't have this subscription row yet, try to find the user by
    # customer_id and create one — covers the case where checkout.session.completed
    # either never fired or fired without a subscription_id attached.
    if not sub and customer_id:
        user = db.query(User).filter(User.stripe_customer_id == customer_id).first()
        if user:
            sub = db.query(Subscription).filter(Subscription.user_id == user.id).first()
            if not sub:
                sub = Subscription(user_id=user.id)
                db.add(sub)
            sub.stripe_subscription_id = subscription_id
            logger.info(
                "Linked subscription row from subscription event",
                user_id=user.id,
                subscription_id=subscription_id,
            )

    if not sub:
        logger.warning(
            "Subscription event for unknown subscription/customer",
            subscription_id=subscription_id,
            customer_id=customer_id,
        )
        return

    sub.status = sub_data.get("status", sub.status)
    period_end = sub_data.get("current_period_end")
    sub.current_period_end = datetime.utcfromtimestamp(period_end) if period_end else None
    sub.cancel_at_period_end = sub_data.get("cancel_at_period_end", False)
    db.commit()

    logger.info("Subscription updated", subscription_id=subscription_id, status=sub.status)


def _handle_subscription_deleted(sub_data: dict, db: Session):
    # Look up by stripe_subscription_id only — if we never stored the
    # ID (price-filter rejected it on creation), we won't find it here
    # and correctly no-op for non-Pro cancellations.
    subscription_id = sub_data.get("id")
    sub = db.query(Subscription).filter(Subscription.stripe_subscription_id == subscription_id).first()
    if not sub:
        return

    sub.status = "canceled"
    db.commit()

    logger.info("Subscription canceled", subscription_id=subscription_id)


def _handle_payment_failed(invoice_data: dict, db: Session):
    # Only mark past_due for invoices on subscriptions we already track —
    # avoids flipping a SteamWatch Pro to past_due because their Ghost
    # invoice failed.
    subscription_id = invoice_data.get("subscription")
    if not subscription_id:
        return
    sub = db.query(Subscription).filter(Subscription.stripe_subscription_id == subscription_id).first()
    if not sub:
        return

    sub.status = "past_due"
    db.commit()
    logger.info("Payment failed (Pro sub flagged past_due)", subscription_id=subscription_id)


@stripe_router.get("/config/public")
async def get_public_config():
    return {"publishable_key": settings.stripe_publishable_key}
