from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.v1.api import api_router
from app.core.config import settings
from app.db.session import SessionLocal
from app import models
from app.core import security

app = FastAPI(title=settings.PROJECT_NAME, openapi_url=f"{settings.API_V1_STR}/openapi.json")

# Set all CORS enabled origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.API_V1_STR)

@app.on_event("startup")
def seed_committee_user():
    db = SessionLocal()
    try:
        committee_id = settings.COMMITTEE_NATIONAL_ID
        user = db.query(models.User).filter(models.User.national_id == committee_id).first()
        if not user:
            user = models.User(
                national_id=committee_id,
                password_hash=security.get_password_hash(settings.COMMITTEE_PASSWORD),
                is_registered=True
            )
            db.add(user)
            db.commit()
            print("Committee user successfully seeded!")
    except Exception as e:
        print(f"Error seeding committee user: {e}")
    finally:
        db.close()

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
