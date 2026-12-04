# Mini-Amazon — Microservices E-Commerce Platform (Saga Pattern)

> **Purpose of this file:** Self-contained architectural ledger and full inventory of every file, database schema, container, and design decision created in this repository so far. Designed so any reviewer or AI assistant can audit the entire project from this single document.

---

## 1. Project Status

- **Phase 1: Setup & Database** — **COMPLETED**
- **Phase 2: Inventory-Service** — **COMPLETED**
- **Phase 3: Order-Service & Saga Pattern** — **COMPLETED**
- **Phase 4: Next.js Glassmorphism Frontend** — **COMPLETED**
- **Phase 5: Technical Interview Prep** — **COMPLETED**

---

## 2. Tech Stack & Architecture

| Layer | Technology | Port (Host → Container) | Responsibility |
| :--- | :--- | :--- | :--- |
| **Order-Service** | Python (FastAPI) | `8001` → `8000` | Users, Carts, Orders, Saga Orchestrator |
| **Inventory-Service** | Python (FastAPI) | `8002` → `8000` | Products, Stock, Reservations, Payments |
| **Database** | MySQL 8.0 | `3306` → `3306` | Isolated schemas (`order_db`, `inventory_db`) |
| **Frontend** | Next.js (App Router), Tailwind CSS, Framer Motion | `3000` → `3000` | Dark-mode Glassmorphism Storefront & Saga UI |
| **Orchestration** | Docker & Docker Compose | — | Bridge network `mini-amazon-net` |

### Core Engineering Feature: Orchestration-Based Saga Pattern
1. Client sends checkout request to **`order-service`**.
2. **`order-service`** creates an order with status `PENDING`, snapshots the cart into `order_items`, clears `cart_items`, and writes a `STARTED` entry to `saga_logs`.
3. **`order-service`** calls **`inventory-service`** synchronously over Docker DNS (`http://inventory-service:8000`) with an `idempotency_key` to verify/deduct stock and process payment.
4. **Success (`200 OK`)**: `order-service` updates the order to `CONFIRMED` and logs `SUCCEEDED`.
5. **Failure (`409 Conflict` / Out of Stock / Payment Failed)**: `order-service` executes a **Compensating Transaction**:
   - Marks the order `CANCELLED` (recording `failure_reason`).
   - Restores the user's `cart_items` from the `order_items` snapshot.
   - Records `COMPENSATED` in `saga_logs`.

---

## 3. Complete File Inventory (Created in Phase 1)

| Path | Type | Description |
| :--- | :--- | :--- |
| `docker-compose.yml` | Infrastructure | Defines `mysql`, `inventory-service`, `order-service`, `frontend`, `mysql_data` volume, and `mini-amazon-net` bridge network. |
| `.env.example` | Config | Template for MySQL credentials, DB names, host ports, and inter-service URLs. |
| `database/init/01_init.sql` | SQL Schema & Seed | Creates `order_db`, `inventory_db`, least-privilege DB users, all tables, constraints, indexes, and demo seed data. |
| `inventory-service/app/__init__.py` | Python Package | Package marker for Inventory-Service. |
| `inventory-service/app/models/__init__.py` | Python Package | SQLAlchemy ORM models directory (Phase 2). |
| `inventory-service/app/schemas/__init__.py` | Python Package | Pydantic request/response schemas directory (Phase 2). |
| `inventory-service/app/routers/__init__.py` | Python Package | FastAPI route handlers directory (Phase 2). |
| `inventory-service/app/services/__init__.py` | Python Package | Business logic layer directory (Phase 2). |
| `order-service/app/__init__.py` | Python Package | Package marker for Order-Service. |
| `order-service/app/models/__init__.py` | Python Package | SQLAlchemy ORM models directory (Phase 3). |
| `order-service/app/schemas/__init__.py` | Python Package | Pydantic request/response schemas directory (Phase 3). |
| `order-service/app/routers/__init__.py` | Python Package | FastAPI route handlers directory (Phase 3). |
| `order-service/app/services/__init__.py` | Python Package | Saga orchestrator & HTTP client directory (Phase 3). |
| `frontend/src/app/.gitkeep` | Directory Marker | Next.js App Router pages directory (Phase 4). |
| `frontend/src/components/.gitkeep` | Directory Marker | UI components directory (Phase 4). |
| `frontend/src/lib/.gitkeep` | Directory Marker | API clients & utilities directory (Phase 4). |
| `README.md` | Documentation | This master project ledger (updated every phase). |

> Note: `ralph-env/` in the workspace root is a pre-existing environment folder and is not part of the Mini-Amazon application.

---

## 4. Exact Specifications of Created Files

### A. `docker-compose.yml`
- **`mysql`**: `mysql:8.0`, container `mini-amazon-mysql`, port `3306:3306`, mounts `mysql_data:/var/lib/mysql` and `./database/init:/docker-entrypoint-initdb.d:ro`, healthcheck using `mysqladmin ping` (10s interval, 5s timeout, 10 retries, 20s start period).
- **`inventory-service`**: builds `./inventory-service`, container `mini-amazon-inventory`, port `${INVENTORY_SERVICE_PORT:-8002}:8000`, `DATABASE_URL=mysql+pymysql://inventory_user:inventory_secret_password@mysql:3306/inventory_db`, depends on `mysql` (`service_healthy`).
- **`order-service`**: builds `./order-service`, container `mini-amazon-order`, port `${ORDER_SERVICE_PORT:-8001}:8000`, `DATABASE_URL=mysql+pymysql://order_user:order_secret_password@mysql:3306/order_db`, `INVENTORY_SERVICE_URL=http://inventory-service:8000`, depends on `mysql` (`service_healthy`) and `inventory-service` (`service_started`).
- **`frontend`**: builds `./frontend`, container `mini-amazon-frontend`, port `${FRONTEND_PORT:-3000}:3000`, `NEXT_PUBLIC_ORDER_API_URL=http://localhost:8001`, `NEXT_PUBLIC_INVENTORY_API_URL=http://localhost:8002`, depends on `order-service` and `inventory-service`.

### B. `.env.example`
Defines defaults:
- `MYSQL_ROOT_PASSWORD=root_secret_password`
- `ORDER_DB_NAME=order_db`, `ORDER_DB_USER=order_user`, `ORDER_DB_PASSWORD=order_secret_password`
- `INVENTORY_DB_NAME=inventory_db`, `INVENTORY_DB_USER=inventory_user`, `INVENTORY_DB_PASSWORD=inventory_secret_password`
- `ORDER_SERVICE_PORT=8001`, `INVENTORY_SERVICE_PORT=8002`, `FRONTEND_PORT=3000`
- `INVENTORY_SERVICE_URL=http://inventory-service:8000`
- `NEXT_PUBLIC_ORDER_API_URL=http://localhost:8001`, `NEXT_PUBLIC_INVENTORY_API_URL=http://localhost:8002`

### C. `database/init/01_init.sql` (Database-per-Service Pattern)
One `mysql:8.0` container hosts two logically isolated databases with zero cross-database foreign keys or joins, enforced by separate MySQL users:

#### `inventory_db` (Owned by `inventory_user`)
1. **`products`**: `id` (PK), `sku` (UNIQUE), `name`, `description`, `category` (indexed), `price` (`DECIMAL(10,2)`), `image_url`, `created_at`, `updated_at`.
2. **`inventory`**: `id` (PK), `product_id` (UNIQUE FK → `products.id`), `stock_quantity` (`INT`, `CHECK >= 0`), `reserved_quantity` (`INT`, `CHECK >= 0`), `version` (`INT`, optimistic locking), `updated_at`.
3. **`stock_reservations`**: `id` (PK), `order_id` (`BIGINT`, indexed logical ref), `product_id` (FK → `products.id`), `quantity`, `status` (`ENUM('RESERVED','RELEASED','FAILED')`), `idempotency_key`, `UNIQUE (idempotency_key, product_id)`, `created_at`.
4. **`payments`**: `id` (PK), `order_id` (`BIGINT`, indexed), `user_id` (`BIGINT`, indexed), `amount` (`DECIMAL(10,2)`), `status` (`ENUM('PENDING','COMPLETED','FAILED','REFUNDED')`), `payment_method` (default `'CARD'`), `transaction_ref` (UNIQUE), `failure_reason`, `created_at`, `updated_at`.

#### `order_db` (Owned by `order_user`)
1. **`users`**: `id` (PK), `name`, `email` (UNIQUE), `password_hash`, `created_at`.
2. **`carts`**: `id` (PK), `user_id` (UNIQUE FK → `users.id`), `created_at`, `updated_at`.
3. **`cart_items`**: `id` (PK), `cart_id` (FK → `carts.id`), `product_id` (logical ref), `product_name`, `unit_price`, `quantity` (`CHECK > 0`), `UNIQUE (cart_id, product_id)`, `created_at`, `updated_at`.
4. **`orders`**: `id` (PK), `user_id` (FK → `users.id`, indexed), `status` (`ENUM('PENDING','CONFIRMED','CANCELLED','FAILED')`, indexed), `total_amount`, `failure_reason`, `idempotency_key` (UNIQUE), `created_at`, `updated_at`.
5. **`order_items`**: `id` (PK), `order_id` (FK → `orders.id`, indexed), `product_id` (logical ref), `product_name`, `unit_price`, `quantity` (`CHECK > 0`).
6. **`saga_logs`**: `id` (PK), `order_id` (FK → `orders.id`, indexed), `step_name`, `status` (`ENUM('STARTED','SUCCEEDED','FAILED','COMPENSATED')`), `details`, `created_at`.

#### Seed Data Summary
- **6 Products** in `inventory_db`:
  1. `Aether Studio ANC Headphones` (`$349.99`, stock: `25`)
  2. `Keychron Q1 Pro Mechanical` (`$199.00`, stock: `14`)
  3. `UltraView 34" OLED Curved` (`$1099.00`, stock: `0` — Out-of-Stock Saga test)
  4. `RTX 5090 Founders Edition` (`$1999.00`, stock: `1` — Low-stock / partial Saga test)
  5. `Logi Viper Carbon Wireless` (`$149.50`, stock: `40`)
  6. `CalDigit TS5 Thunderbolt Dock` (`$399.00`, stock: `10`)
## 5. Phase 2 — Inventory-Service Files & Implementation Details

### Created / Updated Files in `inventory-service/`
| Path | Purpose |
| :--- | :--- |
| `inventory-service/requirements.txt` | FastAPI `0.115.6`, Uvicorn `0.34.0`, SQLAlchemy `2.0.36`, PyMySQL `1.1.1`, Cryptography `44.0.0`, Pydantic `2.10.4`. |
| `inventory-service/Dockerfile` | `python:3.11-slim` image exposing port `8000` running `uvicorn app.main:app`. |
| `inventory-service/.dockerignore` | Excludes `__pycache__`, `.env`, `.venv`, and test caches from Docker build context. |
| `inventory-service/app/database.py` | SQLAlchemy engine (`pool_pre_ping=True`, `pool_recycle=3600`), `SessionLocal`, `Base`, and `get_db` dependency targeting `inventory_db`. |
| `inventory-service/app/models/product.py` | `Product` and `Inventory` ORM models matching `products` and `inventory` tables (`version`, `CHECK` constraints, `available_stock` property). |
| `inventory-service/app/models/reservation.py` | `StockReservation` ORM model and `ReservationStatus` enum (`RESERVED`, `RELEASED`, `FAILED`) with `uq_reservation_idem_product`. |
| `inventory-service/app/models/payment.py` | `Payment` ORM model and `PaymentStatus` enum (`PENDING`, `COMPLETED`, `FAILED`, `REFUNDED`). |
| `inventory-service/app/models/__init__.py` | Exports all Inventory-Service ORM models. |
| `inventory-service/app/schemas/product.py` | `ProductOut` and `ProductListResponse` Pydantic schemas. |
| `inventory-service/app/schemas/inventory.py` | `ReserveStockRequest`/`Response`, `ReleaseStockRequest`/`Response`, `ConfirmStockRequest`/`Response`. |
| `inventory-service/app/schemas/payment.py` | `PaymentProcessRequest`, `PaymentRefundRequest`, `PaymentOut`. |
| `inventory-service/app/schemas/__init__.py` | Exports all Pydantic schemas. |
| `inventory-service/app/services/inventory_service.py` | Core business logic: catalog queries, idempotent `reserve_stock` with Optimistic Locking (`version` CAS + retry loop), `release_stock`, `confirm_stock`, `process_payment`, `refund_payment`. |
| `inventory-service/app/routers/products.py` | `GET /products` (optional `?category=` filter) and `GET /products/{product_id}`. |
| `inventory-service/app/routers/inventory.py` | `POST /inventory/reserve`, `POST /inventory/release`, `POST /inventory/confirm`. |
| `inventory-service/app/routers/payments.py` | `POST /payments/process` and `POST /payments/refund`. |
| `inventory-service/app/routers/__init__.py` | Exports routers. |
| `inventory-service/app/main.py` | FastAPI app entrypoint with CORS (`localhost:3000`), router registration, and `GET /health`. |

### Exposed Inventory-Service Endpoints (Port `8002` → `8000`)
- `GET /health` — Verifies service & MySQL connectivity (`SELECT 1`).
- `GET /products` — Lists all products joined with live `stock_quantity`, `reserved_quantity`, `available_stock`, and `version`.
- `GET /products/{product_id}` — Returns single product & stock state (`404` if missing).
- `POST /inventory/reserve` — Body: `{ product_id, quantity, order_id, idempotency_key }`. Idempotent + Optimistic Locking (`MAX_OPTIMISTIC_RETRIES = 5`). Returns `200` on reservation or idempotent replay; `409 Conflict` on out-of-stock or contention exhaustion.
- `POST /inventory/release` — Body: `{ order_id, product_id, idempotency_key }`. Compensating Saga rollback that idempotently decrements `reserved_quantity` using Optimistic Locking and marks reservation `RELEASED`.
- `POST /inventory/confirm` — Body: `{ order_id, product_id, idempotency_key }`. Finalizes deduction (`stock_quantity -= qty`, `reserved_quantity -= qty`).
- `POST /payments/process` — Body: `{ order_id, user_id, amount, payment_method, simulate_failure }`. Records `COMPLETED` or `FAILED` (`402`) payment.
- `POST /payments/refund` — Body: `{ order_id, reason }`. Compensating refund marking `COMPLETED` payment as `REFUNDED`.

### Optimistic Locking & Concurrency Design (`reserve_stock`)
1. **Idempotency Pre-Check**: Queries `stock_reservations` for `(idempotency_key, product_id)`. If `RESERVED`, returns `200` immediately with `idempotent_replay=True` without touching inventory.
2. **Read & Stock Check**: Reads `Inventory` row (`stock_quantity`, `reserved_quantity`, `version`). Computes `available = stock_quantity - reserved_quantity`. If `available < quantity`, logs a `FAILED` reservation and returns `409 Conflict`.
3. **Atomic Conditional Update (Compare-and-Swap)**: Executes `UPDATE inventory SET reserved_quantity = reserved_quantity + qty, version = version + 1 WHERE product_id = :pid AND version = :current_version AND (stock_quantity - reserved_quantity) >= :qty`.
4. **InnoDB `REPEATABLE READ` Snapshot Reset on Conflict**: If `rowcount == 0` (meaning another transaction committed a version bump first), executes `db.rollback()` + `db.expire_all()` to discard the stale InnoDB repeatable-read snapshot before sleeping briefly (`0.02 * attempt`) and retrying (up to 5 attempts).
5. **Race-Safe Idempotency Commit**: Inserts `StockReservation(status=RESERVED)` and catches `IntegrityError` in case two identical `idempotency_key` requests raced concurrently, returning the winning `RESERVED` record idempotently.


---

## 6. Phase 3 — Order-Service & Saga Orchestrator Files & Details

### Created / Updated Files in `order-service/`
| Path | Purpose |
| :--- | :--- |
| `order-service/requirements.txt` | FastAPI `0.115.6`, Uvicorn `0.34.0`, SQLAlchemy `2.0.36`, PyMySQL `1.1.1`, Cryptography `44.0.0`, Pydantic `2.10.4`, `httpx 0.28.1`. |
| `order-service/Dockerfile` | `python:3.11-slim` image exposing port `8000` running `uvicorn app.main:app`. |
| `order-service/.dockerignore` | Excludes `__pycache__`, `.env`, `.venv`, and test caches from Docker build context. |
| `order-service/app/config.py` | Reads `DATABASE_URL`, `INVENTORY_SERVICE_URL` (`http://inventory-service:8000`), and `HTTP_TIMEOUT_SECONDS` (`10.0`). |
| `order-service/app/database.py` | SQLAlchemy engine (`pool_pre_ping=True`, `pool_recycle=3600`), `SessionLocal`, `Base`, and `get_db`. |
| `order-service/app/models/user.py` | `User` ORM model (`id`, `name`, `email`, `password_hash`, `created_at`). |
| `order-service/app/models/cart.py` | `Cart` and `CartItem` ORM models with `uq_cart_product` and `chk_cart_qty_positive`. |
| `order-service/app/models/order.py` | `Order`, `OrderItem`, `SagaLog` ORM models plus `OrderStatus` (`PENDING`, `CONFIRMED`, `CANCELLED`, `FAILED`) and `SagaStatus` (`STARTED`, `SUCCEEDED`, `FAILED`, `COMPENSATED`). |
| `order-service/app/models/__init__.py` | Exports all Order-Service ORM models. |
| `order-service/app/schemas/cart.py` | `AddToCartRequest`, `UpdateCartItemRequest`, `CartItemOut`, `CartOut`, `RemoveFromCartResponse`. |
| `order-service/app/schemas/order.py` | `CheckoutRequest`, `OrderItemOut`, `SagaLogOut`, `OrderOut`, `CheckoutResponse`. |
| `order-service/app/schemas/__init__.py` | Exports all Pydantic schemas. |
| `order-service/app/services/order_service.py` | Cart CRUD (fetching authoritative product metadata from Inventory-Service) and `checkout_saga` Orchestrator with full compensating transactions. |
| `order-service/app/routers/cart.py` | `GET /cart/{user_id}`, `POST /cart/{user_id}/add`, `PATCH /cart/{user_id}/items/{product_id}`, `DELETE /cart/{user_id}/items/{product_id}`. |
| `order-service/app/routers/orders.py` | `POST /checkout`, `GET /orders/{user_id}`, `GET /orders/detail/{order_id}`. |
| `order-service/app/routers/__init__.py` | Exports routers. |
| `order-service/app/main.py` | FastAPI app entrypoint with CORS (`localhost:3000`), router registration, and `GET /health`. |

### Exposed Order-Service Endpoints (Port `8001` → `8000`)
- `GET /health` — Verifies service & `order_db` MySQL connectivity.
- `GET /cart/{user_id}` — Returns user's cart items, `total_items`, and `total_amount`.
- `POST /cart/{user_id}/add` — Body: `{ product_id, quantity }`. Calls `GET inventory-service:8000/products/{product_id}` for authoritative name & price.
- `PATCH /cart/{user_id}/items/{product_id}` — Body: `{ quantity }`. Updates item quantity.
- `DELETE /cart/{user_id}/items/{product_id}` — Removes item from cart.
- `POST /checkout` — Body: `{ user_id, payment_method, simulate_payment_failure, idempotency_key }`. Runs the Orchestration-Based Checkout Saga.
- `GET /orders/{user_id}` — Lists all orders with `order_items` and `saga_logs`.
- `GET /orders/detail/{order_id}` — Inspects a single order and its Saga timeline.

### Saga Orchestration & Compensation Flow (`checkout_saga`)
1. **Local Checkpoint (`PENDING` + `STARTED`)**: Snapshots `cart_items` into `order_items`, clears `cart_items`, creates `Order(status=PENDING)`, and commits `SagaLog(status=STARTED)`.
2. **Forward Saga Calls (`httpx.AsyncClient`)**:
   - Calls `POST /inventory/reserve` per item (tracking `reserved_items` for partial rollbacks).
   - Calls `POST /payments/process`.
   - Calls `POST /inventory/confirm` per reserved item.
   - Marks `Order(status=CONFIRMED)` and logs `SagaLog(status=SUCCEEDED)`.
3. **Compensating Transaction (`except (SagaStepError, httpx.HTTPError)`)**:
   - If payment had succeeded before a later failure, calls `POST /payments/refund`.
   - Calls `POST /inventory/release` for every item in `reserved_items`.
   - Marks `Order(status=CANCELLED, failure_reason=...)`.
   - Restores every item from `order_items` back into `cart_items`.
   - Logs `SagaLog(step_name="SAGA_COMPENSATION", status=COMPENSATED)` and returns structured error JSON (`409`/`402`/`503`).

---

## 7. Phase 4 — Next.js Glassmorphism Frontend Files & Details

### Created Files in `frontend/`
| Path | Purpose |
| :--- | :--- |
| `frontend/package.json` | Next.js `14.2.21`, React `18.3.1`, Tailwind CSS `3.4.17`, Framer Motion `11.15.0`, Sonner `1.7.1`, Lucide React `0.468.0`, TypeScript `5.7.2`. |
| `frontend/tailwind.config.ts` | Dark-mode config with custom `obsidian` / `slateDeep` colors, `glass-gradient`, `radial-glow`, `glass`, and `glass-glow` shadows. |
| `frontend/postcss.config.mjs` | PostCSS Tailwind & Autoprefixer pipeline. |
| `frontend/next.config.mjs` | Remote image pattern config for `images.unsplash.com`. |
| `frontend/tsconfig.json` | Strict TypeScript config with `@/*` path alias to `./src/*`. |
| `frontend/Dockerfile` & `frontend/.dockerignore` | Multi-stage Node 20 Alpine build exposing port `3000`. |
| `frontend/src/app/globals.css` | Dark base styles plus `.glass-panel` and `.glass-panel-hover` Tailwind utility classes (`bg-white/5 backdrop-blur-xl border border-white/10`). |
| `frontend/src/lib/types.ts` | TypeScript interfaces for `Product`, `CartOut`, `Order`, `SagaLog`, `CheckoutSuccessResponse`, and `SagaRollbackDetail`. |
| `frontend/src/lib/api.ts` | Fetch wrappers (`fetchProducts`, `fetchCart`, `addToCart`, `updateCartItemQuantity`, `removeCartItem`, `checkoutCart`, `fetchOrders`) and `CheckoutSagaError` parser for `409 Conflict` Saga rollbacks. |
| `frontend/src/components/CartContext.tsx` | Global React context syncing the floating Navbar cart badge and mounting Sonner's dark-glass `<Toaster />`. |
| `frontend/src/components/Navbar.tsx` | Floating glassmorphic navbar (`bg-white/5 backdrop-blur-xl border-white/10`) with animated cart item count badge. |
| `frontend/src/components/ProductCard.tsx` | Framer Motion animated product card (`whileHover={{ y: -4, scale: 1.015 }}`), red stock highlight for `0` or `1` stock, and `Add to Cart` action. |
| `frontend/src/components/Skeletons.tsx` | Pulsing dark-glass loading skeletons (`ProductGridSkeleton`, `CartSkeleton`, `OrdersSkeleton`). |
| `frontend/src/app/layout.tsx` | Root dark obsidian layout with radial ambient glow, grid backdrop, `CartProvider`, and `Navbar`. |
| `frontend/src/app/loading.tsx` | Storefront route loading skeleton. |
| `frontend/src/app/page.tsx` | Storefront fetching `GET http://localhost:8002/products` with category filters, stock sync, and Framer Motion transitions. |
| `frontend/src/app/cart/loading.tsx` | Cart route loading skeleton. |
| `frontend/src/app/cart/page.tsx` | Cart & Checkout page (`GET /cart/1`, quantity/remove controls, `POST /checkout`, inline Saga Rollback banner on `409 Conflict`, and auto cart refresh). |
| `frontend/src/app/orders/loading.tsx` | Saga Timeline route loading skeleton. |
| `frontend/src/app/orders/page.tsx` | Order History & Visual Saga Timeline (`GET /orders/1`) rendering green checkmarks (`CONFIRMED`), red crosses + `failure_reason` (`CANCELLED`), and step-by-step `saga_logs`. |

### Frontend Checkout Error Handling (`409 Conflict` / Saga Rollback)
1. `checkoutCart()` in `frontend/src/lib/api.ts` inspects non-2xx responses from `POST /checkout`. When `detail.saga_status` is present, it throws a typed `CheckoutSagaError` carrying the structured `SagaRollbackDetail`.
2. In `frontend/src/app/cart/page.tsx`, the `catch` block detects `CheckoutSagaError` and:
   - Displays an animated red glassmorphic **Saga Compensating Transaction** banner (`Order #id: CANCELLED`, `Saga: COMPENSATED`, `reason`, `released_reservations`).
   - Fires a `sonner` `toast.error` notification summarizing the failure and automatic cart restoration.
   - Calls `refreshCart()` so the user immediately sees their restored items still in `/cart` without losing their selection.

---

## 8. Phase 5 — Technical Interview Prep Summary

- **Deliverable**: Complete Senior Interview Study Guide covering:
  - 2-Minute Elevator Pitch (business problem + Microservices/Saga architecture)
  - 8 Deep-Dive Technical Questions & Ideal Answers grounded in the exact codebase (`Microservices & Saga Pattern`, `Concurrency & Database`, `Frontend/UX`)
  - 1 "Gotcha" Distributed-Failure Question (network failure during compensation + reconciliation path via `saga_logs` and `stock_reservations`)
  - Tailored Software Engineering Internship Resume Bullet Points
- **Local Windows Launcher Scripts**: Added `start.ps1` (one-command startup for MySQL check, `inventory-service`, `order-service`, and `frontend`) and `stop.ps1`.
- **All 5 Phases Complete**: The repository is fully built, verified (`py_compile` + `next build`), and documented.
