import {
  CartOut,
  CheckoutSuccessResponse,
  Order,
  ProductListResponse,
  SagaRollbackDetail,
} from "./types";

export const ORDER_API_URL =
  process.env.NEXT_PUBLIC_ORDER_API_URL || "http://localhost:8001";

export const INVENTORY_API_URL =
  process.env.NEXT_PUBLIC_INVENTORY_API_URL || "http://localhost:8002";

export const DEMO_USER_ID = 1;

export class CheckoutSagaError extends Error {
  status: number;
  rollback: SagaRollbackDetail | null;

  constructor(status: number, message: string, rollback: SagaRollbackDetail | null = null) {
    super(message);
    this.name = "CheckoutSagaError";
    this.status = status;
    this.rollback = rollback;
  }
}

export async function fetchProducts(): Promise<ProductListResponse> {
  const res = await fetch(`${INVENTORY_API_URL}/products`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Failed to load products (HTTP ${res.status})`);
  }
  return res.json();
}

export async function fetchCart(userId: number = DEMO_USER_ID): Promise<CartOut> {
  const res = await fetch(`${ORDER_API_URL}/cart/${userId}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Failed to load cart (HTTP ${res.status})`);
  }
  return res.json();
}

export async function addToCart(
  productId: number,
  quantity: number = 1,
  userId: number = DEMO_USER_ID
): Promise<CartOut> {
  const res = await fetch(`${ORDER_API_URL}/cart/${userId}/add`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ product_id: productId, quantity }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.detail || `Failed to add item to cart (HTTP ${res.status})`);
  }
  return res.json();
}

export async function updateCartItemQuantity(
  productId: number,
  quantity: number,
  userId: number = DEMO_USER_ID
): Promise<CartOut> {
  const res = await fetch(`${ORDER_API_URL}/cart/${userId}/items/${productId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ quantity }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.detail || `Failed to update cart item (HTTP ${res.status})`);
  }
  return res.json();
}

export async function removeCartItem(
  productId: number,
  userId: number = DEMO_USER_ID
): Promise<{ message: string; product_id: number; cart: CartOut }> {
  const res = await fetch(`${ORDER_API_URL}/cart/${userId}/items/${productId}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.detail || `Failed to remove cart item (HTTP ${res.status})`);
  }
  return res.json();
}

export async function checkoutCart(options?: {
  userId?: number;
  paymentMethod?: string;
  simulatePaymentFailure?: boolean;
}): Promise<CheckoutSuccessResponse> {
  const res = await fetch(`${ORDER_API_URL}/checkout`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      user_id: options?.userId ?? DEMO_USER_ID,
      payment_method: options?.paymentMethod ?? "CARD",
      simulate_payment_failure: options?.simulatePaymentFailure ?? false,
    }),
  });

  if (!res.ok) {
    const payload = await res.json().catch(() => ({}));
    const detail = payload?.detail;
    if (detail && typeof detail === "object" && "saga_status" in detail) {
      const rollback = detail as SagaRollbackDetail;
      throw new CheckoutSagaError(
        res.status,
        rollback.reason || rollback.message || "Checkout Saga rolled back.",
        rollback
      );
    }
    throw new CheckoutSagaError(
      res.status,
      typeof detail === "string" ? detail : `Checkout failed (HTTP ${res.status})`,
      null
    );
  }

  return res.json();
}

export async function fetchOrders(userId: number = DEMO_USER_ID): Promise<Order[]> {
  const res = await fetch(`${ORDER_API_URL}/orders/${userId}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch orders (HTTP ${res.status})`);
  }
  return res.json();
}

export function formatCurrency(value: number | string): string {
  const num = typeof value === "string" ? parseFloat(value) : value;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(Number.isFinite(num) ? num : 0);
}
