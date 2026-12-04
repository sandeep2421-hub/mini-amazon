from datetime import datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sku: str
    name: str
    description: str
    category: str
    price: Decimal
    image_url: Optional[str] = None
    stock_quantity: int
    reserved_quantity: int
    available_stock: int
    version: int
    created_at: datetime


class ProductListResponse(BaseModel):
    total: int
    products: List[ProductOut]
