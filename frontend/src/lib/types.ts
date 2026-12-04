export interface Product {
  id: number;
  sku: string;
  name: string;
  description: string;
  category: string;
  price: number | string;
  image_url: string | null;
  stock_quantity: number;
  reserved_quantity: number;
  available_stock: number;
  version: number;
  created_at: string;
}

export interface ProductListResponse {
  total: number;
  products: Product[];
}

export interface CartItem {
  id: number;
  product_id: number;
  product_name: string;
  unit_price: number | string;
  quantity: number;
  subtotal: number | string;
}

export interface CartOut {
  cart_id: number;
  user_id: number;
  total_items: number;
  total_amount: number | string;
  items: CartItem[];
  updated_at?: string | null;
}

export interface SagaLog {
  id: number;
  order_id: number;
  step_name: string;
  status: "STARTED" | "SUCCEEDED" | "FAILED" | "COMPENSATED";
  details: string | null;
  created_at: string;
}

export interface OrderItem {
  id: number;
  product_id: number;
  product_name: string;
  unit_price: number | string;
  quantity: number;
}

export interface Order {
  id: number;
  user_id: number;
  status: "PENDING" | "CONFIRMED" | "CANCELLED" | "FAILED";
  total_amount: number | string;
  failure_reason: string | null;
  idempotency_key: string;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
  saga_logs: SagaLog[];
}

export interface CheckoutSuccessResponse {
  message: string;
  order: Order;
  payment_transaction_ref?: string | null;
  idempotent_replay: boolean;
}

export interface SagaRollbackDetail {
  message: string;
  reason: string;
  order_id: number;
  order_status: "CANCELLED" | string;
  saga_status: "COMPENSATED" | string;
  cart_restored: boolean;
  released_reservations: number;
}
