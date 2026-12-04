from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.routers import inventory, payments, products

app = FastAPI(
    title="Mini-Amazon Inventory-Service",
    description="Microservice managing products, optimistic-locked stock reservations, and payments.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(products.router)
app.include_router(inventory.router)
app.include_router(payments.router)


@app.get("/health", tags=["Health"])
def health_check(db: Session = Depends(get_db)):
    """Verify service responsiveness and MySQL connectivity."""
    db.execute(text("SELECT 1"))
    return {"status": "healthy", "service": "inventory-service", "database": "connected"}
