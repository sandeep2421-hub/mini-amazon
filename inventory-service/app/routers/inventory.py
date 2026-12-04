from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import (
    ConfirmStockRequest,
    ConfirmStockResponse,
    ReleaseStockRequest,
    ReleaseStockResponse,
    ReserveStockRequest,
    ReserveStockResponse,
)
from app.services import inventory_service

router = APIRouter(prefix="/inventory", tags=["Inventory"])


@router.post("/reserve", response_model=ReserveStockResponse)
def reserve_stock(req: ReserveStockRequest, db: Session = Depends(get_db)):
    """
    Reserve stock for an order using Idempotency + Optimistic Locking (`version` column).
    Returns 409 Conflict when stock is insufficient or contention exceeds retries.
    """
    return inventory_service.reserve_stock(db, req)


@router.post("/release", response_model=ReleaseStockResponse)
def release_stock(req: ReleaseStockRequest, db: Session = Depends(get_db)):
    """
    Compensating transaction endpoint for Saga rollbacks.
    Releases previously reserved stock back to available inventory.
    """
    return inventory_service.release_stock(db, req)


@router.post("/confirm", response_model=ConfirmStockResponse)
def confirm_stock(req: ConfirmStockRequest, db: Session = Depends(get_db)):
    """Finalize stock deduction once payment succeeds."""
    return inventory_service.confirm_stock(db, req)
