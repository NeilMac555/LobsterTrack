import httpx
import structlog
from datetime import datetime
from typing import Optional

from app.config import get_settings

logger = structlog.get_logger()
settings = get_settings()


class TelegramNotifier:
    """
    Service to send Telegram notifications for Syndicate Moves.
    """

    def __init__(self):
        self.bot_token = settings.telegram_bot_token
        self.channel_id = settings.telegram_channel_id
        self.teaser_channel_id = settings.telegram_teaser_channel_id
        self.base_url = f"https://api.telegram.org/bot{self.bot_token}"

    def is_configured(self) -> bool:
        """Check if Telegram credentials are configured."""
        return bool(self.bot_token and self.channel_id)

    async def send_syndicate_alert(
        self,
        home_team: str,
        away_team: str,
        outcome_name: str,
        outcome_type: str,  # 'H', 'D', 'A', 'O', 'U', 'AH'
        current_odds: float,
        prob_change: float,
        minutes_to_kickoff: int,
        market: str = '1x2',
        best_price: Optional[dict] = None,
        high_conviction: bool = False,
        stake_units: float = 1.0,
    ) -> bool:
        """
        Send a Syndicate Move alert to Telegram channel.
        prob_change is the implied probability shift in percentage points.
        best_price is an optional {"price": float, "bookmaker": str} dict —
        when present, the alert tells subscribers where they can still get
        the OLD price.
        Returns True if sent successfully.
        """
        if not self.is_configured():
            logger.warning("Telegram not configured, skipping alert")
            return False

        # Format time to kickoff
        hours = minutes_to_kickoff // 60
        mins = minutes_to_kickoff % 60
        if hours > 0:
            time_str = f"{hours}h {mins}m"
        else:
            time_str = f"{mins}m"

        # Format market indicator
        if market == '1x2':
            market_label = outcome_type  # H, D, or A
        elif market == 'totals':
            market_label = outcome_type  # O or U
        else:
            market_label = "AH"

        # Best-price line — only included if a strictly higher price is
        # still available somewhere else.
        best_line = f"\nTracked price: {current_odds:.2f} @ Pinnacle (fallback)"
        if best_price and best_price.get("price") is not None:
            try:
                bp = float(best_price["price"])
                book = best_price.get("bookmaker") or "?"
                best_line = f"\n💰 Tracked price: {bp:.2f} @ {book} (before commission)"
            except (TypeError, ValueError):
                best_line = ""

        # Header tier — 🔥 prefix on the high-conviction band (odds
        # ≥ SYNDICATE_FIRE_TIER_ODDS at alert time). Caller passes the
        # flag; we just render it. Cohort analysis showed steam on
        # heavy dogs carries materially more signal than the
        # favourite/coinflip range.
        header = "🔥🚨 LATE SHARP ACTION" if high_conviction else "🚨 LATE SHARP ACTION"

        # Build message
        message = f"""{header}

{home_team} vs {away_team}
→ {outcome_name} ({market_label}) @ {current_odds:.2f}
↓ {abs(prob_change):.1f}pp implied prob in last 3h{best_line}
Stake: {stake_units:g}u
⏱ Kickoff: {time_str}

https://www.steamwatch.io"""

        return await self._send_message(message)

    @staticmethod
    def render_teaser(home_team: str, away_team: str, minutes_to_kickoff: int) -> str:
        """The public teaser for a Pro alert. Wording approved by Neil, 2026-11-28.

        It shows the match and the time to kickoff and nothing else. The
        blocked-out lines are a fixed pattern on purpose: their length,
        the header and the best-price line are the same on every teaser,
        so the layout can never hint at the side, the price or the size
        of the move. Do not pass any of those values in here.
        """
        hours, mins = divmod(max(minutes_to_kickoff, 0), 60)
        time_str = f"{hours}h {mins}m" if hours > 0 else f"{mins}m"
        return f"""🚨 LATE SHARP ACTION

{home_team} vs {away_team}
→ ██████ @ █.██
↓ █.█pp implied prob
💰 Best price: █.██ @ ██████
⏱ Kickoff: {time_str}

🔒 Side and price are live for Pro members now.

Get full access to the new and improved SteamWatch Pro:
https://www.steamwatch.io/pro
Code STEAM50, 50% off for life"""

    async def send_teaser(self, home_team: str, away_team: str, minutes_to_kickoff: int) -> bool:
        """Post the teaser to the public channel. False when no teaser channel is set."""
        if not (self.bot_token and self.teaser_channel_id):
            return False
        if str(self.teaser_channel_id) == str(self.channel_id):
            # Never post a teaser into the Pro channel itself.
            return False
        return await self._send_message(
            self.render_teaser(home_team, away_team, minutes_to_kickoff),
            chat_id=self.teaser_channel_id,
        )

    async def _send_message(self, text: str, chat_id: Optional[str] = None) -> bool:
        """Send a message to the Telegram channel (the Pro channel unless chat_id is given)."""
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.post(
                    f"{self.base_url}/sendMessage",
                    json={
                        "chat_id": chat_id or self.channel_id,
                        "text": text,
                        "parse_mode": "HTML",
                        "disable_web_page_preview": True
                    }
                )

                if response.status_code == 200:
                    logger.info("Telegram alert sent successfully")
                    return True
                else:
                    logger.error(
                        "Failed to send Telegram alert",
                        status=response.status_code,
                        response=response.text
                    )
                    return False

        except Exception as e:
            logger.error("Error sending Telegram alert", error=str(e))
            return False

    async def test_connection(self) -> dict:
        """Test the Telegram bot connection."""
        if not self.is_configured():
            return {"success": False, "error": "Telegram not configured"}

        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(f"{self.base_url}/getMe")

                if response.status_code == 200:
                    data = response.json()
                    return {
                        "success": True,
                        "bot_name": data.get("result", {}).get("username")
                    }
                else:
                    return {"success": False, "error": response.text}

        except Exception as e:
            return {"success": False, "error": str(e)}


# Singleton instance
telegram_notifier = TelegramNotifier()
