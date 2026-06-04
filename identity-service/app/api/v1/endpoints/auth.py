from datetime import timedelta
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import models, schemas
from app.api import deps
from app.core import security
from app.core.config import settings

router = APIRouter()

@router.post("/register", response_model=schemas.user.UserInDB)
def register(
    user_in: schemas.user.UserCreate,
    db: Session = Depends(deps.get_db)
) -> Any:
    user = db.query(models.User).filter(models.User.national_id == user_in.national_id).first()
    if not user:
        # For coursework demo, auto-whitelist
        user = models.User(national_id=user_in.national_id)
        db.add(user)
        db.commit()
        db.refresh(user)
    
    if user.is_registered:
        raise HTTPException(status_code=400, detail="User already registered")
    
    user.password_hash = security.get_password_hash(user_in.password)
    user.is_registered = True
    db.commit()
    db.refresh(user)
    return user

@router.post("/login")
def login(
    user_in: schemas.user.UserLogin,
    db: Session = Depends(deps.get_db)
) -> Any:
    user = db.query(models.User).filter(models.User.national_id == user_in.national_id).first()
    if not user or not user.is_registered or not security.verify_password(user_in.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    is_committee = (user.national_id == settings.COMMITTEE_NATIONAL_ID)
    access_token = security.create_access_token(subject=user.national_id, is_committee=is_committee)
    return {"access_token": access_token, "token_type": "bearer"}
