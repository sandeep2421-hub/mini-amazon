from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import (
    AddToCartRequest,
    CartOut,
    RemoveFromCartResponse,
    UpdateCartItemRequest,
)
from app.services import order_service

router = APIRouter(prefix="/cart", tags=["Cart"])


@router.get("/{user_id}", response_model=CartOut)
def get_cart(user_id: int, db: Session = Depends(get_db)):
    """View a user's current shopping cart contents."""
    return order_service.get_cart(db, user_id=user_id)


@router.post("/{user_id}/add", response_model=CartOut)
async def add_to_cart(
    user_id: int, req: AddToCartRequest, db: Session = Depends(get_db)
):
    """Add a product to the user's cart (fetches authoritative price from Inventory-Service)."""
    return await order_service.add_to_cart(db, user_id=user_id, req=req)


@router.patch("/{user_id}/items/{product_id}", response_model=CartOut)
def update_cart_item(
    user_id: int,
    product_id: int,
    req: UpdateCartItemRequest,
    db: Session = Depends(get_db),
):
    """Update the quantity of a product already in the user's cart."""
    return order_service.update_cart_item_quantity(
        db, user_id=user_id, product_id=product_id, quantity=req.quantity
    )


@router.delete("/{user_id}/items/{product_id}", response_model=RemoveFromCartResponse)
def remove_cart_item(user_id: int, product_id: int, db: Session = Depends(get_db)):
    """Remove a specific item from the user's cart."""
    return order_service.remove_cart_item(db, user_id=user_id, product_id=product_id)
