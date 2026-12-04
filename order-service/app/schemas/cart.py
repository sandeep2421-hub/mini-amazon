from datetime import datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class AddToCartRequest(BaseModel):
    product_id: int = Field(..., gt=0, description="Product ID from Inventory-Service")
    quantity: int = Field(default=1, gt=0, description="Quantity to add (must be > 0)")


class UpdateCartItemRequest(BaseModel):
    quantity: int = Field(..., gt=0, description="New quantity (must be > 0)")


class CartItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    product_name: str
    unit_price: Decimal
    quantity: int
    subtotal: Decimal


class CartOut(BaseModel):
    cart_id: int
    user_id: int
    total_items: int
    total_amount: Decimal
    items: List[CartItemOut]
    updated_at: Optional[datetime] = None


class RemoveFromCartResponse(BaseModel):
    message: str
    product_id: int
    cart: CartOut
