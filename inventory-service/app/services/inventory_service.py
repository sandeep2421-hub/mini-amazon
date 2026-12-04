import time
import uuid
from typing import List, Optional

from fastapi import HTTPException, status
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.models import (
    Inventory,
    Payment,
    PaymentStatus,
    Product,
    ReservationStatus,
    StockReservation,
)
from app.schemas import (
    ConfirmStockRequest,
    ConfirmStockResponse,
    PaymentOut,
    PaymentProcessRequest,
    PaymentRefundRequest,
    ProductOut,
    ReleaseStockRequest,
    ReleaseStockResponse,
    ReserveStockRequest,
    ReserveStockResponse,
)

MAX_OPTIMISTIC_RETRIES = 5


def _to_product_out(product: Product) -> ProductOut:
    inv = product.inventory
    stock_qty = inv.stock_quantity if inv else 0
    reserved_qty = inv.reserved_quantity if inv else 0
    version = inv.version if inv else 1
    return ProductOut(
        id=product.id,
        sku=product.sku,
        name=product.name,
        description=product.description,
        category=product.category,
        price=product.price,
        image_url=product.image_url,
        stock_quantity=stock_qty,
        reserved_quantity=reserved_qty,
        available_stock=max(0, stock_qty - reserved_qty),
        version=version,
        created_at=product.created_at,
    )


def list_products(db: Session, category: Optional[str] = None) -> List[ProductOut]:
    query = db.query(Product).options(joinedload(Product.inventory))
    if category:
        query = query.filter(Product.category == category)
    products = query.order_by(Product.id.asc()).all()
    return [_to_product_out(p) for p in products]


def get_product_by_id(db: Session, product_id: int) -> ProductOut:
    product = (
        db.query(Product)
        .options(joinedload(Product.inventory))
        .filter(Product.id == product_id)
        .first()
    )
    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Product with id={product_id} not found.",
        )
    return _to_product_out(product)


def reserve_stock(db: Session, req: ReserveStockRequest) -> ReserveStockResponse:
    """
    Reserve stock using Idempotency + Optimistic Locking on the `version` column.
    Prevents lost updates under concurrent checkout traffic without long DB row locks.
    """
    # 1. Idempotency Check: return immediately if this key+product was already processed
    existing = (
        db.query(StockReservation)
        .filter(
            StockReservation.idempotency_key == req.idempotency_key,
            StockReservation.product_id == req.product_id,
        )
        .first()
    )
    if existing:
        inv = db.query(Inventory).filter(Inventory.product_id == req.product_id).first()
        if existing.status == ReservationStatus.RESERVED:
            return ReserveStockResponse(
                status="RESERVED",
                order_id=existing.order_id,
                product_id=existing.product_id,
                quantity_reserved=existing.quantity,
                available_stock_remaining=inv.available_stock if inv else 0,
                inventory_version=inv.version if inv else 1,
                idempotency_key=existing.idempotency_key,
                idempotent_replay=True,
                message="Idempotent replay: stock already reserved for this request.",
            )
        if existing.status == ReservationStatus.RELEASED:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This reservation idempotency_key was already released by a rollback.",
            )
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This reservation idempotency_key previously failed due to insufficient stock.",
        )

    # 2. Optimistic Locking Retry Loop
    for attempt in range(1, MAX_OPTIMISTIC_RETRIES + 1):
        inv = (
            db.query(Inventory)
            .filter(Inventory.product_id == req.product_id)
            .first()
        )
        if not inv:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Inventory record for product_id={req.product_id} not found.",
            )

        available = inv.stock_quantity - inv.reserved_quantity
        if available < req.quantity:
            # Record failed reservation attempt for auditability
            failed_res = StockReservation(
                order_id=req.order_id,
                product_id=req.product_id,
                quantity=req.quantity,
                status=ReservationStatus.FAILED,
                idempotency_key=req.idempotency_key,
            )
            try:
                db.add(failed_res)
                db.commit()
            except IntegrityError:
                db.rollback()

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Out of stock for product_id={req.product_id}: "
                    f"requested={req.quantity}, available={max(0, available)}."
                ),
            )

        current_version = inv.version

        # 3. Atomic Compare-and-Swap UPDATE guarded by `version == current_version`
        stmt = (
            update(Inventory)
            .where(
                Inventory.product_id == req.product_id,
                Inventory.version == current_version,
                (Inventory.stock_quantity - Inventory.reserved_quantity) >= req.quantity,
            )
            .values(
                reserved_quantity=Inventory.reserved_quantity + req.quantity,
                version=Inventory.version + 1,
            )
        )
        result = db.execute(stmt)

        if result.rowcount == 0:
            # Version mismatch: another transaction modified this row concurrently.
            # Rollback ends InnoDB's REPEATABLE READ snapshot; expire_all clears ORM cache.
            db.rollback()
            db.expire_all()
            time.sleep(0.02 * attempt)
            continue

        # 4. We won the optimistic lock — insert the reservation row and commit atomically
        reservation = StockReservation(
            order_id=req.order_id,
            product_id=req.product_id,
            quantity=req.quantity,
            status=ReservationStatus.RESERVED,
            idempotency_key=req.idempotency_key,
        )
        db.add(reservation)
        try:
            db.commit()
        except IntegrityError:
            # Another identical request with the same idempotency_key won the race
            db.rollback()
            db.expire_all()
            raced = (
                db.query(StockReservation)
                .filter(
                    StockReservation.idempotency_key == req.idempotency_key,
                    StockReservation.product_id == req.product_id,
                )
                .first()
            )
            inv_after = db.query(Inventory).filter(Inventory.product_id == req.product_id).first()
            if raced and raced.status == ReservationStatus.RESERVED:
                return ReserveStockResponse(
                    status="RESERVED",
                    order_id=raced.order_id,
                    product_id=raced.product_id,
                    quantity_reserved=raced.quantity,
                    available_stock_remaining=inv_after.available_stock if inv_after else 0,
                    inventory_version=inv_after.version if inv_after else 1,
                    idempotency_key=raced.idempotency_key,
                    idempotent_replay=True,
                    message="Idempotent replay after concurrent duplicate request.",
                )
            raise

        db.expire_all()
        updated_inv = db.query(Inventory).filter(Inventory.product_id == req.product_id).first()
        return ReserveStockResponse(
            status="RESERVED",
            order_id=req.order_id,
            product_id=req.product_id,
            quantity_reserved=req.quantity,
            available_stock_remaining=updated_inv.available_stock,
            inventory_version=updated_inv.version,
            idempotency_key=req.idempotency_key,
            idempotent_replay=False,
            message="Stock reserved successfully.",
        )

    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail=(
            f"Optimistic locking conflict for product_id={req.product_id} "
            f"after {MAX_OPTIMISTIC_RETRIES} retries. Please retry."
        ),
    )


def release_stock(db: Session, req: ReleaseStockRequest) -> ReleaseStockResponse:
    """
    Compensating transaction endpoint for Saga rollbacks.
    Idempotently releases previously reserved stock back to available inventory.
    """
    reservation = (
        db.query(StockReservation)
        .filter(
            StockReservation.idempotency_key == req.idempotency_key,
            StockReservation.product_id == req.product_id,
            StockReservation.order_id == req.order_id,
        )
        .first()
    )
    if not reservation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=(
                f"No reservation found for order_id={req.order_id}, "
                f"product_id={req.product_id}, idempotency_key={req.idempotency_key}."
            ),
        )

    inv = db.query(Inventory).filter(Inventory.product_id == req.product_id).first()
    if not inv:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Inventory record for product_id={req.product_id} not found.",
        )

    if reservation.status == ReservationStatus.RELEASED:
        return ReleaseStockResponse(
            status="RELEASED",
            order_id=req.order_id,
            product_id=req.product_id,
            quantity_released=0,
            available_stock=inv.available_stock,
            inventory_version=inv.version,
            idempotent_replay=True,
            message="Idempotent replay: reservation was already released.",
        )

    if reservation.status == ReservationStatus.FAILED:
        return ReleaseStockResponse(
            status="FAILED",
            order_id=req.order_id,
            product_id=req.product_id,
            quantity_released=0,
            available_stock=inv.available_stock,
            inventory_version=inv.version,
            idempotent_replay=False,
            message="Reservation previously failed; no reserved stock to release.",
        )

    qty_to_release = reservation.quantity

    for attempt in range(1, MAX_OPTIMISTIC_RETRIES + 1):
        inv = db.query(Inventory).filter(Inventory.product_id == req.product_id).first()
        current_version = inv.version

        stmt = (
            update(Inventory)
            .where(
                Inventory.product_id == req.product_id,
                Inventory.version == current_version,
                Inventory.reserved_quantity >= qty_to_release,
            )
            .values(
                reserved_quantity=Inventory.reserved_quantity - qty_to_release,
                version=Inventory.version + 1,
            )
        )
        result = db.execute(stmt)

        if result.rowcount == 0:
            db.rollback()
            db.expire_all()
            time.sleep(0.02 * attempt)
            continue

        reservation_row = (
            db.query(StockReservation)
            .filter(StockReservation.id == reservation.id)
            .first()
        )
        reservation_row.status = ReservationStatus.RELEASED
        db.commit()

        db.expire_all()
        updated_inv = db.query(Inventory).filter(Inventory.product_id == req.product_id).first()
        return ReleaseStockResponse(
            status="RELEASED",
            order_id=req.order_id,
            product_id=req.product_id,
            quantity_released=qty_to_release,
            available_stock=updated_inv.available_stock,
            inventory_version=updated_inv.version,
            idempotent_replay=False,
            message="Reserved stock released successfully via compensating action.",
        )

    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail="Optimistic locking conflict while releasing reserved stock; please retry.",
    )


def confirm_stock(db: Session, req: ConfirmStockRequest) -> ConfirmStockResponse:
    """
    Finalize a stock reservation once payment succeeds:
    decrements both `stock_quantity` and `reserved_quantity` atomically.
    """
    reservation = (
        db.query(StockReservation)
        .filter(
            StockReservation.idempotency_key == req.idempotency_key,
            StockReservation.product_id == req.product_id,
            StockReservation.order_id == req.order_id,
        )
        .first()
    )
    if not reservation or reservation.status != ReservationStatus.RESERVED:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Active RESERVED stock reservation not found to confirm.",
        )

    qty = reservation.quantity
    for attempt in range(1, MAX_OPTIMISTIC_RETRIES + 1):
        inv = db.query(Inventory).filter(Inventory.product_id == req.product_id).first()
        if not inv:
            raise HTTPException(status_code=404, detail="Inventory not found.")

        stmt = (
            update(Inventory)
            .where(
                Inventory.product_id == req.product_id,
                Inventory.version == inv.version,
                Inventory.stock_quantity >= qty,
                Inventory.reserved_quantity >= qty,
            )
            .values(
                stock_quantity=Inventory.stock_quantity - qty,
                reserved_quantity=Inventory.reserved_quantity - qty,
                version=Inventory.version + 1,
            )
        )
        result = db.execute(stmt)
        if result.rowcount == 0:
            db.rollback()
            db.expire_all()
            time.sleep(0.02 * attempt)
            continue

        db.commit()
        db.expire_all()
        updated_inv = db.query(Inventory).filter(Inventory.product_id == req.product_id).first()
        return ConfirmStockResponse(
            status="CONFIRMED",
            order_id=req.order_id,
            product_id=req.product_id,
            quantity_confirmed=qty,
            stock_quantity=updated_inv.stock_quantity,
            reserved_quantity=updated_inv.reserved_quantity,
            inventory_version=updated_inv.version,
            message="Stock permanently deducted after payment confirmation.",
        )

    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail="Optimistic locking conflict while confirming stock deduction.",
    )


def process_payment(db: Session, req: PaymentProcessRequest) -> PaymentOut:
    """Process or simulate failure for an order payment inside Inventory-Service."""
    if req.simulate_failure:
        payment = Payment(
            order_id=req.order_id,
            user_id=req.user_id,
            amount=req.amount,
            status=PaymentStatus.FAILED,
            payment_method=req.payment_method,
            transaction_ref=f"TXN-FAIL-{uuid.uuid4().hex[:12].upper()}",
            failure_reason="Payment declined by simulated gateway.",
        )
        db.add(payment)
        db.commit()
        db.refresh(payment)
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail="Payment declined by simulated gateway.",
        )

    payment = Payment(
        order_id=req.order_id,
        user_id=req.user_id,
        amount=req.amount,
        status=PaymentStatus.COMPLETED,
        payment_method=req.payment_method,
        transaction_ref=f"TXN-{uuid.uuid4().hex[:12].upper()}",
    )
    db.add(payment)
    db.commit()
    db.refresh(payment)
    return PaymentOut.model_validate(payment)


def refund_payment(db: Session, req: PaymentRefundRequest) -> PaymentOut:
    """Compensating refund for a completed payment during Saga rollback."""
    payment = (
        db.query(Payment)
        .filter(Payment.order_id == req.order_id, Payment.status == PaymentStatus.COMPLETED)
        .first()
    )
    if not payment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No COMPLETED payment found for order_id={req.order_id}.",
        )
    payment.status = PaymentStatus.REFUNDED
    payment.failure_reason = req.reason
    db.commit()
    db.refresh(payment)
    return PaymentOut.model_validate(payment)
