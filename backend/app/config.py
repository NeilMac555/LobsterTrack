from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # Database - defaults to SQLite for local testing
    database_url: str = "sqlite:///./lobstertrack.db"

    # The Odds API
    odds_api_key: str = ""
    odds_api_base_url: str = "https://api.the-odds-api.com/v4"

    sportmonks_api_token: str = ""

    # Scheduler
    fetch_interval_minutes: int = 15

    # Logging
    log_level: str = "INFO"

    # Telegram notifications
    telegram_bot_token: str = ""
    telegram_channel_id: str = ""
    # Public channel that gets a teaser (match and kickoff time only) each
    # time a Pro alert fires. Empty = no teasers are sent.
    telegram_teaser_channel_id: str = ""
    admin_notify_email: str = "neilmac@bookieinsiders.io"  # Where sign-up/payment alerts go

    # Auth
    jwt_secret: str = "change-me-in-production"
    jwt_expiry_hours: int = 168  # 7 days
    magic_link_expiry_minutes: int = 15
    frontend_url: str = "http://localhost:5173"

    # Stripe
    # Comma-separated local IDs awaiting manual review. Only applies to reconciliation.
    stripe_reconcile_hold_user_ids: str = ""
    stripe_secret_key: str = ""
    stripe_publishable_key: str = ""
    stripe_webhook_secret: str = ""
    stripe_price_id: str = ""
    # Yearly Pro price. Empty means the yearly plan is switched off.
    stripe_annual_price_id: str = ""

    @property
    def stripe_pro_price_ids(self) -> list[str]:
        """Every Stripe price that counts as SteamWatch Pro."""
        return [p for p in (self.stripe_price_id, self.stripe_annual_price_id) if p]

    # Email (Resend)
    resend_api_key: str = ""
    email_from: str = "SteamWatch <noreply@steamwatch.io>"

    # League mappings for The Odds API. Format: sport_key for the API.
    # Order here does NOT drive frontend display order (that's entirely
    # controlled by LEAGUE_CONFIG's key order in frontend/src/types/index.ts) —
    # this dict only affects backend fetch/scheduling iteration order.
    leagues: dict = {
        "soccer_epl": "English Premier League",
        "soccer_efl_champ": "EFL Championship",
        "soccer_spain_la_liga": "La Liga",
        "soccer_germany_bundesliga": "Bundesliga",
        "soccer_france_ligue_one": "Ligue 1",
        "soccer_italy_serie_a": "Serie A",
        "soccer_uefa_champs_league": "Champions League",
        # UCL qualifying finished 26 Aug 2026 — removed from polling per
        # Neil (2026-09-02) so an empty sport stops costing Odds API
        # credits every tick. Restore when qualifying returns in July 2027.
        # "soccer_uefa_champs_league_qualification": "Champions League Qualifying",
        "soccer_uefa_europa_league": "Europa League",
        "soccer_uefa_europa_conference_league": "Conference League",
        # Nations League polling off per Neil (2026-11-27): the November
        # window ended 17 Nov and the next games are 25 Mar 2027, but the
        # listed fixtures still cost 3 Odds API credits every 15 minutes
        # (~8,600 a month). Restore in the week before 25 Mar 2027.
        # "soccer_uefa_nations_league": "UEFA Nations League",
        "soccer_fifa_world_cup": "FIFA World Cup",
    }

    class Config:
        env_file = ".env"
        extra = "ignore"


@lru_cache()
def get_settings() -> Settings:
    return Settings()
