# Mini-Amazon

An e-commerce demo that coordinates checkout across order and inventory services while restoring the cart and compensating stock or payment changes when a saga step fails.

## Architecture

```text
Browser (Next.js :3000)
  ├── Order API      (:8001) ── order_db
  │      └── checkout saga ──HTTP──> Inventory API (:8002) ── inventory_db
  └── Product/catalog requests ────> Inventory API

Docker Compose network; MySQL 8.0 hosts the two service-owned databases.
```

## Guarantees & Engineering Decisions

- Services own separate databases and use no cross-database joins or foreign keys.
- Stock reservations use a versioned compare-and-swap update, availability condition, and bounded retry to handle concurrent requests.
- Reservation and checkout idempotency keys make duplicate requests safe; database uniqueness constraints arbitrate concurrent duplicates.
- Checkout records saga state and item snapshots; failures trigger stock release, payment refund when applicable, order cancellation, and cart restoration.
- Compose waits for MySQL health before starting services; service database engines use connection pre-ping and recycling.

## Measured Results / Tests

- No performance measurements or automated test suite are documented in the repository.
- The existing project notes report verification with `py_compile` and `next build`; they include no result counts or timing measurements.

## How to Run

From the repository root, start the full stack:

```bash
docker compose up --build -d
```

Open `http://localhost:3000`. The APIs are available at `http://localhost:8001` (orders) and `http://localhost:8002` (inventory). To stop the stack:

```bash
docker compose down
```

For local Python service development, run in each service directory:

```bash
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

No Maven project or Maven commands are present in this repository.

## Tech Stack

- **Frontend:** Next.js 14, React 18, TypeScript, Tailwind CSS, Framer Motion
- **Services:** Python 3.11, FastAPI, Uvicorn, SQLAlchemy, Pydantic, HTTPX (order service)
- **Persistence:** MySQL 8.0, PyMySQL; separate `order_db` and `inventory_db`
- **Runtime:** Docker, Docker Compose
