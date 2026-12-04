from datetime import datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class CheckoutRequest(BaseModel):
    user_id: int = Field(default=1, gt=0, description="User checking out")
    payment_method: str = Field(default="CARD", max_length=50)
    simulate_payment_failure: bool = Field(
        default=False,
        description="Set true to simulate a payment gateway failure and trigger Saga rollback",
    )
    idempotency_key: Optional[str] = Field(
        default=None,
        max_length=128,
        description="Optional client-supplied idempotency key; auto-generated if omitted",
    )


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    product_name: str
    unit_price: Decimal
    quantity: int


class SagaLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: int
    step_name: str
    status: str
    details: Optional[str] = None
    created_at: datetime


class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    status: str
    total_amount: Decimal
    failure_reason: Optional[str] = None
    idempotency_key: str
    created_at: datetime
    updated_at: datetime
    items: List[OrderItemOut]
    saga_logs: List[SagaLogOut]


class CheckoutResponse(BaseModel):
    message: str
    order: OrderOut
    payment_transaction_ref: Optional[str] = None
    idempotent_replay: bool = False
