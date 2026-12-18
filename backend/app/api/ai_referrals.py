"""Anonymous daily counts. Only fixed labels are accepted; never store raw URLs."""
from datetime import datetime, timezone
from typing import Literal
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import Column, Date, Integer, String
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session
from app.models.database import Base, get_db

router = APIRouter()


class Entry(BaseModel):
    source: Literal['chatgpt', 'claude', 'perplexity', 'gemini', 'copilot', 'grok']
    landing: Literal['home', 'closing-lines', 'dropping-odds', 'steam-results', 'football-odds-alerts',
                     'compare/pinnacle-odds-dropper', 'pro', 'pro/demo', 'tools/match-predictor', 'about', 'blog', 'other']


class Visit(Entry):
    stage: Literal['visit', 'demo']


class DailyReferral(Base):
    __tablename__ = 'ai_referral_daily'
    day = Column(Date, primary_key=True)
    source = Column(String(16), primary_key=True)
    landing = Column(String(48), primary_key=True)
    stage = Column(String(8), primary_key=True)
    hits = Column(Integer, nullable=False)


@router.post('/ai-referral', status_code=204)
def record(entry: Visit, db: Session = Depends(get_db)):
    insert = sqlite_insert if db.get_bind().dialect.name == 'sqlite' else pg_insert
    stmt = insert(DailyReferral).values(day=datetime.now(timezone.utc).date(), source=entry.source,
                                       landing=entry.landing, stage=entry.stage, hits=1)
    db.execute(stmt.on_conflict_do_update(index_elements=['day', 'source', 'landing', 'stage'],
                                         set_={'hits': DailyReferral.hits + 1}))
    db.commit()

