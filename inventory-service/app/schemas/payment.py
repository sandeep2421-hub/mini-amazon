from datetime import datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class PaymentProcessRequest(BaseModel):
    order_id: int = Field(..., gt=0)
    user_id: int = Field(..., gt=0)
    amount: Decimal = Field(..., gt=0)
    payment_method: str = Field(default="CARD", max_length=50)
    simulate_failure: bool = Field(
        default=False,
        description="Optional flag to test payment-failure Saga rollbacks",
    )


class PaymentRefundRequest(BaseModel):
    order_id: int = Field(..., gt=0)
    reason: Optional[str] = Field(default="Saga compensating refund", max_length=255)


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: int
    user_id: int
    amount: Decimal
    status: str
    payment_method: str
    transaction_ref: Optional[str] = None
    failure_reason: Optional[str] = None
    created_at: datetime
