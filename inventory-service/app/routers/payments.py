from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import PaymentOut, PaymentProcessRequest, PaymentRefundRequest
from app.services import inventory_service

router = APIRouter(prefix="/payments", tags=["Payments"])


@router.post("/process", response_model=PaymentOut)
def process_payment(req: PaymentProcessRequest, db: Session = Depends(get_db)):
    """Process order payment (supports simulated failure for Saga testing)."""
    return inventory_service.process_payment(db, req)


@router.post("/refund", response_model=PaymentOut)
def refund_payment(req: PaymentRefundRequest, db: Session = Depends(get_db)):
    """Compensating refund endpoint for Saga rollbacks."""
    return inventory_service.refund_payment(db, req)
