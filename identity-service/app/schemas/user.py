from typing import Optional
from pydantic import BaseModel

class UserBase(BaseModel):
    national_id: str

class UserCreate(UserBase):
    password: str

class UserLogin(UserBase):
    password: str

class UserUpdate(BaseModel):
    is_registered: Optional[bool] = None
    has_received_signature: Optional[bool] = None

class UserInDB(UserBase):
    id: int
    is_registered: bool
    has_received_signature: bool

    class Config:
        from_attributes = True

class SignatureRequest(BaseModel):
    blinded_token: str
