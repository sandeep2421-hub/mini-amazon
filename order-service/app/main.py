from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.routers import cart, orders

app = FastAPI(
    title="Mini-Amazon Order-Service",
    description="Microservice managing users, carts, orders, and the Checkout Saga Orchestrator.",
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

app.include_router(cart.router)
app.include_router(orders.router)


@app.get("/health", tags=["Health"])
def health_check(db: Session = Depends(get_db)):
    """Verify service responsiveness and MySQL connectivity."""
    db.execute(text("SELECT 1"))
    return {"status": "healthy", "service": "order-service", "database": "connected"}
