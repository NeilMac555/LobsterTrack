"""/api/steam-map: the Team Steam Map (services/steam_map.py). Pro only."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import require_user
from app.models.database import get_db
from app.models.user import User
from app.services import steam_map as sm

router = APIRouter(tags=["steam-map"])


def require_pro(user: User = Depends(require_user)):
    if not user.subscription or user.subscription.status != "active":
        raise HTTPException(403, "The Team Steam Map requires a SteamWatch Pro subscription")


@router.get("/steam-map", dependencies=[Depends(require_pro)])
def steam_map(db: Session = Depends(get_db)):
    return sm.payload(db)
