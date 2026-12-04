from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import CheckoutRequest, CheckoutResponse, OrderOut
from app.services import order_service

router = APIRouter(tags=["Orders & Checkout Saga"])


@router.post("/checkout", response_model=CheckoutResponse)
async def checkout(req: CheckoutRequest, db: Session = Depends(get_db)):
    """
    Orchestration-Based Saga Checkout endpoint.
    Coordinates stock reservation, payment, confirmation, and automatic compensating rollback.
    """
    return await order_service.checkout_saga(db, req=req)


@router.get("/orders/{user_id}", response_model=List[OrderOut])
def get_user_orders(user_id: int, db: Session = Depends(get_db)):
    """List all orders (with items and Saga audit logs) for a given user."""
    return order_service.list_user_orders(db, user_id=user_id)


@router.get("/orders/detail/{order_id}", response_model=OrderOut)
def get_order_detail(order_id: int, db: Session = Depends(get_db)):
    """Inspect a specific order and its complete Saga execution trail."""
    return order_service.get_order_detail(db, order_id=order_id)
