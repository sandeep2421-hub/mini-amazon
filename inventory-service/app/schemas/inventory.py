from typing import Optional

from pydantic import BaseModel, Field


class ReserveStockRequest(BaseModel):
    product_id: int = Field(..., gt=0, description="Target product ID")
    quantity: int = Field(..., gt=0, description="Quantity to reserve (must be > 0)")
    order_id: int = Field(..., gt=0, description="Order ID from Order-Service")
    idempotency_key: str = Field(
        ...,
        min_length=1,
        max_length=128,
        description="Unique key preventing duplicate reservations on retries",
    )


class ReserveStockResponse(BaseModel):
    status: str
    order_id: int
    product_id: int
    quantity_reserved: int
    available_stock_remaining: int
    inventory_version: int
    idempotency_key: str
    idempotent_replay: bool = False
    message: str


class ReleaseStockRequest(BaseModel):
    order_id: int = Field(..., gt=0, description="Order ID to compensate")
    product_id: int = Field(..., gt=0, description="Product ID to release")
    idempotency_key: str = Field(
        ...,
        min_length=1,
        max_length=128,
        description="Idempotency key of the original reservation",
    )


class ReleaseStockResponse(BaseModel):
    status: str
    order_id: int
    product_id: int
    quantity_released: int
    available_stock: int
    inventory_version: int
    idempotent_replay: bool = False
    message: str


class ConfirmStockRequest(BaseModel):
    order_id: int = Field(..., gt=0)
    product_id: int = Field(..., gt=0)
    idempotency_key: str = Field(..., min_length=1, max_length=128)


class ConfirmStockResponse(BaseModel):
    status: str
    order_id: int
    product_id: int
    quantity_confirmed: int
    stock_quantity: int
    reserved_quantity: int
    inventory_version: int
    message: str
