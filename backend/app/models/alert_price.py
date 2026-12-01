"""Immutable price evidence for new alerts; legacy Pinnacle records stay intact."""
from datetime import datetime
from sqlalchemy import Column, Integer, Float, String, DateTime, JSON
from .database import Base


class AlertPrice(Base):
    __tablename__ = 'alert_prices'
    alert_id = Column(Integer, primary_key=True)
    odds = Column(Float, nullable=False)
    bookmaker = Column(String(100), nullable=False)
    bookmaker_key = Column(String(50), nullable=False)
    captured_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    quote_updated_at = Column(DateTime, nullable=True)
    basis = Column(String(40), nullable=False)
    candidates = Column(JSON, nullable=True)


class AlertStake(Base):
    """Frozen at send time, never inferred again from a rescheduled kickoff."""
    __tablename__ = 'alert_stakes'
    alert_id = Column(Integer, primary_key=True)
    units = Column(Float, nullable=False)
    minutes_to_kickoff = Column(Float, nullable=False)
    rule = Column(String(60), nullable=False)
