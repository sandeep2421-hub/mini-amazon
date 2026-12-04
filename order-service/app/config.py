import os

DATABASE_URL: str = os.getenv(
    "DATABASE_URL",
    "mysql+pymysql://order_user:order_secret_password@localhost:3306/order_db",
)

INVENTORY_SERVICE_URL: str = os.getenv(
    "INVENTORY_SERVICE_URL",
    "http://inventory-service:8000",
).rstrip("/")

HTTP_TIMEOUT_SECONDS: float = float(os.getenv("HTTP_TIMEOUT_SECONDS", "10.0"))
