from sqlalchemy import Column, Integer, String, Boolean
from sqlalchemy.ext.declarative import declarative_base

Base = declarative_base()

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    national_id = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=True)
    is_registered = Column(Boolean, default=False)
    has_received_signature = Column(Boolean, default=False)
    blinded_token = Column(String, nullable=True)
    signature_issued = Column(String, nullable=True)
