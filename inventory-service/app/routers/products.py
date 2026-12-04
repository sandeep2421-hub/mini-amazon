from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import ProductListResponse, ProductOut
from app.services import inventory_service

router = APIRouter(prefix="/products", tags=["Products"])


@router.get("", response_model=ProductListResponse)
def get_products(
    category: Optional[str] = Query(default=None, description="Optional category filter"),
    db: Session = Depends(get_db),
):
    """Return the catalog of products with live available stock counts."""
    items = inventory_service.list_products(db, category=category)
    return ProductListResponse(total=len(items), products=items)


@router.get("/{product_id}", response_model=ProductOut)
def get_product(product_id: int, db: Session = Depends(get_db)):
    """Return a single product and its current inventory state."""
    return inventory_service.get_product_by_id(db, product_id=product_id)
