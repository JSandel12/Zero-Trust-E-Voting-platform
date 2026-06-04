from typing import Any
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import models, schemas
from app.api import deps
from app.services.rsa_service import rsa_service

router = APIRouter()

@router.get("/public-key")
def get_public_key() -> Any:
    return rsa_service.public_key

@router.post("/request-signature")
def request_signature(
    req: schemas.user.SignatureRequest,
    current_user: models.user.User = Depends(deps.get_current_user),
    db: Session = Depends(deps.get_db)
) -> Any:
    if current_user.has_received_signature:
        if current_user.blinded_token and current_user.blinded_token == req.blinded_token:
            return {"signature": current_user.signature_issued}
        raise HTTPException(status_code=403, detail="Signature already issued")
    
    try:
        m_prime = int(req.blinded_token)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid blinded token format")

    s_prime = rsa_service.sign_blinded_token(m_prime)
    
    current_user.blinded_token = req.blinded_token
    current_user.signature_issued = str(s_prime)
    current_user.has_received_signature = True
    db.commit()
    
    return {"signature": str(s_prime)}
