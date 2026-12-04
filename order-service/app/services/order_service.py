import uuid
from decimal import Decimal
from typing import Dict, List

import httpx
from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.config import HTTP_TIMEOUT_SECONDS, INVENTORY_SERVICE_URL
from app.models import (
    Cart,
    CartItem,
    Order,
    OrderItem,
    OrderStatus,
    SagaLog,
    SagaStatus,
    User,
)
from app.schemas import (
    AddToCartRequest,
    CartItemOut,
    CartOut,
    CheckoutRequest,
    CheckoutResponse,
    OrderOut,
    RemoveFromCartResponse,
)


class SagaStepError(Exception):
    """Raised when a remote Saga participant rejects or fails a step."""

    def __init__(self, status_code: int, reason: str):
        self.status_code = status_code
        self.reason = reason
        super().__init__(reason)


def _extract_error_detail(resp: httpx.Response) -> str:
    try:
        payload = resp.json()
        if isinstance(payload, dict) and "detail" in payload:
            return str(payload["detail"])
        return str(payload)
    except Exception:
        return resp.text or f"HTTP {resp.status_code}"


def _ensure_user_and_cart(db: Session, user_id: int) -> Cart:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with id={user_id} not found.",
        )

    cart = (
        db.query(Cart)
        .options(joinedload(Cart.items))
        .filter(Cart.user_id == user_id)
        .first()
    )
    if not cart:
        cart = Cart(user_id=user_id)
        db.add(cart)
        db.commit()
        db.refresh(cart)
    return cart


def _serialize_cart(cart: Cart) -> CartOut:
    items_out: List[CartItemOut] = []
    total_amount = Decimal("0.00")
    total_items = 0

    for item in cart.items:
        subtotal = Decimal(item.unit_price) * item.quantity
        total_amount += subtotal
        total_items += item.quantity
        items_out.append(
            CartItemOut(
                id=item.id,
                product_id=item.product_id,
                product_name=item.product_name,
                unit_price=item.unit_price,
                quantity=item.quantity,
                subtotal=subtotal,
            )
        )

    return CartOut(
        cart_id=cart.id,
        user_id=cart.user_id,
        total_items=total_items,
        total_amount=total_amount,
        items=items_out,
        updated_at=cart.updated_at,
    )


def get_cart(db: Session, user_id: int) -> CartOut:
    cart = _ensure_user_and_cart(db, user_id)
    return _serialize_cart(cart)


async def add_to_cart(db: Session, user_id: int, req: AddToCartRequest) -> CartOut:
    cart = _ensure_user_and_cart(db, user_id)

    # Fetch authoritative product info (name & price) from Inventory-Service
    try:
        async with httpx.AsyncClient(timeout=HTTP_TIMEOUT_SECONDS) as client:
            resp = await client.get(f"{INVENTORY_SERVICE_URL}/products/{req.product_id}")
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Unable to reach Inventory-Service: {exc}",
        )

    if resp.status_code == 404:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Product with id={req.product_id} not found in Inventory-Service.",
        )
    if resp.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Inventory-Service error: {_extract_error_detail(resp)}",
        )

    product_data = resp.json()
    product_name = product_data["name"]
    unit_price = Decimal(str(product_data["price"]))

    existing_item = (
        db.query(CartItem)
        .filter(CartItem.cart_id == cart.id, CartItem.product_id == req.product_id)
        .first()
    )
    if existing_item:
        existing_item.quantity += req.quantity
        existing_item.product_name = product_name
        existing_item.unit_price = unit_price
    else:
        db.add(
            CartItem(
                cart_id=cart.id,
                product_id=req.product_id,
                product_name=product_name,
                unit_price=unit_price,
                quantity=req.quantity,
            )
        )

    db.commit()
    db.expire_all()
    refreshed_cart = _ensure_user_and_cart(db, user_id)
    return _serialize_cart(refreshed_cart)


def update_cart_item_quantity(
    db: Session, user_id: int, product_id: int, quantity: int
) -> CartOut:
    cart = _ensure_user_and_cart(db, user_id)
    item = (
        db.query(CartItem)
        .filter(CartItem.cart_id == cart.id, CartItem.product_id == product_id)
        .first()
    )
    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Product id={product_id} not found in user's cart.",
        )
    item.quantity = quantity
    db.commit()
    db.expire_all()
    return _serialize_cart(_ensure_user_and_cart(db, user_id))


def remove_cart_item(db: Session, user_id: int, product_id: int) -> RemoveFromCartResponse:
    cart = _ensure_user_and_cart(db, user_id)
    item = (
        db.query(CartItem)
        .filter(CartItem.cart_id == cart.id, CartItem.product_id == product_id)
        .first()
    )
    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Product id={product_id} not found in user's cart.",
        )
    db.delete(item)
    db.commit()
    db.expire_all()
    updated = _serialize_cart(_ensure_user_and_cart(db, user_id))
    return RemoveFromCartResponse(
        message="Item removed from cart.",
        product_id=product_id,
        cart=updated,
    )


def list_user_orders(db: Session, user_id: int) -> List[OrderOut]:
    orders = (
        db.query(Order)
        .options(joinedload(Order.items), joinedload(Order.saga_logs))
        .filter(Order.user_id == user_id)
        .order_by(Order.id.desc())
        .all()
    )
    return [OrderOut.model_validate(o) for o in orders]


def get_order_detail(db: Session, order_id: int) -> OrderOut:
    order = (
        db.query(Order)
        .options(joinedload(Order.items), joinedload(Order.saga_logs))
        .filter(Order.id == order_id)
        .first()
    )
    if not order:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Order with id={order_id} not found.",
        )
    return OrderOut.model_validate(order)


async def checkout_saga(db: Session, req: CheckoutRequest) -> CheckoutResponse:
    """
    Orchestration-Based Saga for Checkout:
      1. Create PENDING order + snapshot order_items + clear cart + log STARTED.
      2. Reserve stock for each item in Inventory-Service.
      3. Process payment in Inventory-Service.
      4. Confirm stock deduction in Inventory-Service & mark order CONFIRMED + SUCCEEDED.
      5. On ANY failure (409 Out of Stock, 402 Payment Failed, or network error):
         Execute Compensating Transaction:
           - Refund payment (if already charged)
           - Release any partial stock reservations in Inventory-Service
           - Mark Order as CANCELLED
           - Restore cart_items from order_items snapshot
           - Log COMPENSATED in saga_logs
    """
    order_idem_key = req.idempotency_key or f"order-{req.user_id}-{uuid.uuid4().hex}"

    # 0. Idempotency check if client reused an idempotency_key
    existing_order = (
        db.query(Order)
        .options(joinedload(Order.items), joinedload(Order.saga_logs))
        .filter(Order.idempotency_key == order_idem_key)
        .first()
    )
    if existing_order:
        if existing_order.status == OrderStatus.CONFIRMED:
            return CheckoutResponse(
                message="Idempotent replay: order already confirmed.",
                order=OrderOut.model_validate(existing_order),
                idempotent_replay=True,
            )
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "message": f"Order with idempotency_key={order_idem_key} already exists with status={existing_order.status.value}.",
                "order_id": existing_order.id,
                "order_status": existing_order.status.value,
            },
        )

    # 1. Read user's cart_items
    cart = _ensure_user_and_cart(db, req.user_id)
    if not cart.items:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot checkout an empty cart.",
        )

    cart_snapshot = list(cart.items)
    total_amount = sum(
        (Decimal(item.unit_price) * item.quantity for item in cart_snapshot),
        Decimal("0.00"),
    )

    # 2. Create Order (PENDING) + snapshot order_items + clear cart
    order = Order(
        user_id=req.user_id,
        status=OrderStatus.PENDING,
        total_amount=total_amount,
        idempotency_key=order_idem_key,
    )
    db.add(order)
    db.flush()  # Generates order.id before inserting child rows

    for item in cart_snapshot:
        db.add(
            OrderItem(
                order_id=order.id,
                product_id=item.product_id,
                product_name=item.product_name,
                unit_price=item.unit_price,
                quantity=item.quantity,
            )
        )

    # Clear cart right away; compensating transaction restores it if Saga fails
    db.query(CartItem).filter(CartItem.cart_id == cart.id).delete()

    # 3. Log STARTED entry in saga_logs
    db.add(
        SagaLog(
            order_id=order.id,
            step_name="SAGA_CHECKOUT",
            status=SagaStatus.STARTED,
            details=f"Created PENDING order #{order.id} for {len(cart_snapshot)} item(s), total=${total_amount}.",
        )
    )
    db.commit()

    # Reload order with items attached for the Saga execution
    order = (
        db.query(Order)
        .options(joinedload(Order.items))
        .filter(Order.id == order.id)
        .first()
    )

    reserved_items: List[Dict] = []
    payment_completed = False
    payment_txn_ref = None

    try:
        async with httpx.AsyncClient(timeout=HTTP_TIMEOUT_SECONDS) as client:
            # 4. Reserve stock for each item in Inventory-Service
            for item in order.items:
                item_idem_key = f"{order_idem_key}-item-{item.product_id}"
                reserve_resp = await client.post(
                    f"{INVENTORY_SERVICE_URL}/inventory/reserve",
                    json={
                        "product_id": item.product_id,
                        "quantity": item.quantity,
                        "order_id": order.id,
                        "idempotency_key": item_idem_key,
                    },
                )

                if reserve_resp.status_code != 200:
                    err_detail = _extract_error_detail(reserve_resp)
                    db.add(
                        SagaLog(
                            order_id=order.id,
                            step_name=f"RESERVE_STOCK_PRODUCT_{item.product_id}",
                            status=SagaStatus.FAILED,
                            details=err_detail,
                        )
                    )
                    db.commit()
                    raise SagaStepError(status_code=reserve_resp.status_code, reason=err_detail)

                reserved_items.append(
                    {
                        "product_id": item.product_id,
                        "quantity": item.quantity,
                        "idempotency_key": item_idem_key,
                    }
                )
                db.add(
                    SagaLog(
                        order_id=order.id,
                        step_name=f"RESERVE_STOCK_PRODUCT_{item.product_id}",
                        status=SagaStatus.SUCCEEDED,
                        details=f"Reserved qty={item.quantity} (idem={item_idem_key}).",
                    )
                )
                db.commit()

            # 5. Process Payment in Inventory-Service
            payment_resp = await client.post(
                f"{INVENTORY_SERVICE_URL}/payments/process",
                json={
                    "order_id": order.id,
                    "user_id": order.user_id,
                    "amount": float(order.total_amount),
                    "payment_method": req.payment_method,
                    "simulate_failure": req.simulate_payment_failure,
                },
            )

            if payment_resp.status_code != 200:
                err_detail = _extract_error_detail(payment_resp)
                db.add(
                    SagaLog(
                        order_id=order.id,
                        step_name="PROCESS_PAYMENT",
                        status=SagaStatus.FAILED,
                        details=err_detail,
                    )
                )
                db.commit()
                raise SagaStepError(status_code=payment_resp.status_code, reason=err_detail)

            payment_completed = True
            payment_txn_ref = payment_resp.json().get("transaction_ref")
            db.add(
                SagaLog(
                    order_id=order.id,
                    step_name="PROCESS_PAYMENT",
                    status=SagaStatus.SUCCEEDED,
                    details=f"Payment succeeded (ref={payment_txn_ref}).",
                )
            )
            db.commit()

            # 6. Confirm stock deduction in Inventory-Service
            for res_item in reserved_items:
                confirm_resp = await client.post(
                    f"{INVENTORY_SERVICE_URL}/inventory/confirm",
                    json={
                        "order_id": order.id,
                        "product_id": res_item["product_id"],
                        "idempotency_key": res_item["idempotency_key"],
                    },
                )
                if confirm_resp.status_code != 200:
                    err_detail = _extract_error_detail(confirm_resp)
                    raise SagaStepError(status_code=confirm_resp.status_code, reason=err_detail)

            # 7. Mark Order CONFIRMED & log SUCCEEDED
            order.status = OrderStatus.CONFIRMED
            db.add(
                SagaLog(
                    order_id=order.id,
                    step_name="SAGA_CHECKOUT",
                    status=SagaStatus.SUCCEEDED,
                    details=f"Order #{order.id} CONFIRMED. Stock deducted and payment settled.",
                )
            )
            db.commit()

            confirmed_order = (
                db.query(Order)
                .options(joinedload(Order.items), joinedload(Order.saga_logs))
                .filter(Order.id == order.id)
                .first()
            )
            return CheckoutResponse(
                message="Checkout Saga completed successfully. Order confirmed!",
                order=OrderOut.model_validate(confirmed_order),
                payment_transaction_ref=payment_txn_ref,
                idempotent_replay=False,
            )

    except (SagaStepError, httpx.HTTPError) as exc:
        if isinstance(exc, SagaStepError):
            http_status = exc.status_code
            failure_reason = exc.reason
        else:
            http_status = status.HTTP_503_SERVICE_UNAVAILABLE
            failure_reason = f"Inter-service communication failure: {exc}"

        # ====================================================================
        # COMPENSATING TRANSACTION (SAGA ROLLBACK)
        # ====================================================================
        released_count = 0
        async with httpx.AsyncClient(timeout=HTTP_TIMEOUT_SECONDS) as comp_client:
            # A. Refund payment if it had already completed
            if payment_completed:
                try:
                    refund_resp = await comp_client.post(
                        f"{INVENTORY_SERVICE_URL}/payments/refund",
                        json={"order_id": order.id, "reason": failure_reason[:255]},
                    )
                    if refund_resp.status_code == 200:
                        db.add(
                            SagaLog(
                                order_id=order.id,
                                step_name="REFUND_PAYMENT",
                                status=SagaStatus.COMPENSATED,
                                details=f"Refunded payment {payment_txn_ref}.",
                            )
                        )
                except httpx.HTTPError as refund_exc:
                    db.add(
                        SagaLog(
                            order_id=order.id,
                            step_name="REFUND_PAYMENT",
                            status=SagaStatus.FAILED,
                            details=f"Failed to refund payment: {refund_exc}",
                        )
                    )

            # B. Release any partial stock reservations made before the failure
            for res_item in reserved_items:
                try:
                    rel_resp = await comp_client.post(
                        f"{INVENTORY_SERVICE_URL}/inventory/release",
                        json={
                            "order_id": order.id,
                            "product_id": res_item["product_id"],
                            "idempotency_key": res_item["idempotency_key"],
                        },
                    )
                    if rel_resp.status_code == 200:
                        released_count += 1
                        db.add(
                            SagaLog(
                                order_id=order.id,
                                step_name=f"RELEASE_STOCK_PRODUCT_{res_item['product_id']}",
                                status=SagaStatus.COMPENSATED,
                                details=f"Released reserved qty={res_item['quantity']}.",
                            )
                        )
                except httpx.HTTPError as rel_exc:
                    db.add(
                        SagaLog(
                            order_id=order.id,
                            step_name=f"RELEASE_STOCK_PRODUCT_{res_item['product_id']}",
                            status=SagaStatus.FAILED,
                            details=f"Failed to release reservation: {rel_exc}",
                        )
                    )

        # C. Mark Order as CANCELLED
        order.status = OrderStatus.CANCELLED
        order.failure_reason = failure_reason[:255]

        # D. Restore the user's cart_items from the order_items snapshot
        for oi in order.items:
            existing_cart_item = (
                db.query(CartItem)
                .filter(CartItem.cart_id == cart.id, CartItem.product_id == oi.product_id)
                .first()
            )
            if existing_cart_item:
                existing_cart_item.quantity += oi.quantity
            else:
                db.add(
                    CartItem(
                        cart_id=cart.id,
                        product_id=oi.product_id,
                        product_name=oi.product_name,
                        unit_price=oi.unit_price,
                        quantity=oi.quantity,
                    )
                )

        # E. Log final COMPENSATED entry in saga_logs
        db.add(
            SagaLog(
                order_id=order.id,
                step_name="SAGA_COMPENSATION",
                status=SagaStatus.COMPENSATED,
                details=(
                    f"Order #{order.id} CANCELLED due to: {failure_reason}. "
                    f"Released {released_count}/{len(reserved_items)} partial reservation(s) "
                    f"and restored {len(order.items)} item(s) to cart."
                ),
            )
        )
        db.commit()

        raise HTTPException(
            status_code=http_status,
            detail={
                "message": "Checkout failed — Saga compensating transaction executed.",
                "reason": failure_reason,
                "order_id": order.id,
                "order_status": OrderStatus.CANCELLED.value,
                "saga_status": SagaStatus.COMPENSATED.value,
                "cart_restored": True,
                "released_reservations": released_count,
            },
        )
