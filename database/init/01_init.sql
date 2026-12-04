-- ============================================================================
-- Mini-Amazon Microservices Database Initialization Script
-- Pattern: Database-per-Service (Logical Isolation with Dedicated Users)
-- ============================================================================

-- 1. Create isolated databases for each microservice
CREATE DATABASE IF NOT EXISTS order_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS inventory_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 2. Create service-specific least-privilege database users
CREATE USER IF NOT EXISTS 'order_user'@'%' IDENTIFIED BY 'order_secret_password';
CREATE USER IF NOT EXISTS 'inventory_user'@'%' IDENTIFIED BY 'inventory_secret_password';

GRANT ALL PRIVILEGES ON order_db.* TO 'order_user'@'%';
GRANT ALL PRIVILEGES ON inventory_db.* TO 'inventory_user'@'%';
FLUSH PRIVILEGES;

-- ============================================================================
-- INVENTORY-SERVICE SCHEMA (inventory_db)
-- Owns: products, inventory (stock), stock_reservations, payments
-- ============================================================================
USE inventory_db;

CREATE TABLE IF NOT EXISTS products (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    sku VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    category VARCHAR(100) NOT NULL,
    price DECIMAL(10, 2) NOT NULL,
    image_url VARCHAR(500) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_products_category (category)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inventory (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    product_id BIGINT NOT NULL UNIQUE,
    stock_quantity INT NOT NULL DEFAULT 0,
    reserved_quantity INT NOT NULL DEFAULT 0,
    version INT NOT NULL DEFAULT 1,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_stock_non_negative CHECK (stock_quantity >= 0),
    CONSTRAINT chk_reserved_non_negative CHECK (reserved_quantity >= 0),
    CONSTRAINT fk_inventory_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stock_reservations (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    order_id BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    quantity INT NOT NULL,
    status ENUM('RESERVED', 'RELEASED', 'FAILED') NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_reservation_idem_product (idempotency_key, product_id),
    INDEX idx_reservations_order (order_id),
    CONSTRAINT fk_reservation_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payments (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    order_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    status ENUM('PENDING', 'COMPLETED', 'FAILED', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
    payment_method VARCHAR(50) NOT NULL DEFAULT 'CARD',
    transaction_ref VARCHAR(128) NULL UNIQUE,
    failure_reason VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_payments_order (order_id),
    INDEX idx_payments_user (user_id)
) ENGINE=InnoDB;

-- ============================================================================
-- ORDER-SERVICE SCHEMA (order_db)
-- Owns: users, carts, cart_items, orders, order_items, saga_logs
-- ============================================================================
USE order_db;

CREATE TABLE IF NOT EXISTS users (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS carts (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL UNIQUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_cart_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cart_items (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    cart_id BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    product_name VARCHAR(255) NOT NULL,
    unit_price DECIMAL(10, 2) NOT NULL,
    quantity INT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_cart_qty_positive CHECK (quantity > 0),
    UNIQUE KEY uq_cart_product (cart_id, product_id),
    CONSTRAINT fk_cart_item_cart FOREIGN KEY (cart_id) REFERENCES carts(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS orders (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    status ENUM('PENDING', 'CONFIRMED', 'CANCELLED', 'FAILED') NOT NULL DEFAULT 'PENDING',
    total_amount DECIMAL(10, 2) NOT NULL,
    failure_reason VARCHAR(255) NULL,
    idempotency_key VARCHAR(128) NOT NULL UNIQUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_orders_user (user_id),
    INDEX idx_orders_status (status),
    CONSTRAINT fk_order_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_items (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    order_id BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    product_name VARCHAR(255) NOT NULL,
    unit_price DECIMAL(10, 2) NOT NULL,
    quantity INT NOT NULL,
    CONSTRAINT chk_order_qty_positive CHECK (quantity > 0),
    INDEX idx_order_items_order (order_id),
    CONSTRAINT fk_order_item_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS saga_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    order_id BIGINT NOT NULL,
    step_name VARCHAR(100) NOT NULL,
    status ENUM('STARTED', 'SUCCEEDED', 'FAILED', 'COMPENSATED') NOT NULL,
    details TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_saga_order (order_id),
    CONSTRAINT fk_saga_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================================
-- SEED DATA FOR TESTING & SAGA ROLLBACK DEMONSTRATION
-- ============================================================================
USE inventory_db;

INSERT INTO products (sku, name, description, category, price, image_url) VALUES
('AMZ-HEAD-001', 'Aether Studio ANC Headphones', 'Flagship spatial-audio wireless headphones with 45h battery and titanium drivers.', 'Audio', 349.99, 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800'),
('AMZ-KEYB-002', 'Keychron Q1 Pro Mechanical', 'CNC aluminum gasket-mounted wireless custom mechanical keyboard.', 'Peripherals', 199.00, 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=800'),
('AMZ-MONI-003', 'UltraView 34" OLED Curved', '240Hz QD-OLED ultrawide monitor with 0.03ms response time and USB-C PD.', 'Monitors', 1099.00, 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=800'),
('AMZ-GPU-004', 'RTX 5090 Founders Edition', 'Limited-drop flagship workstation GPU. Ideal for testing Out-of-Stock Saga rollbacks!', 'Components', 1999.00, 'https://images.unsplash.com/photo-1591488320449-011701bb6704?w=800'),
('AMZ-MICE-005', 'Logi Viper Carbon Wireless', '49g magnesium-alloy esports mouse with 8KHz polling rate.', 'Peripherals', 149.50, 'https://images.unsplash.com/photo-1527814050087-3793815479db?w=800'),
('AMZ-DOCK-006', 'CalDigit TS5 Thunderbolt Dock', '18-port Thunderbolt 5 workstation hub with 140W host charging.', 'Accessories', 399.00, 'https://images.unsplash.com/photo-1625842268584-8f3296236761?w=800');

-- Note: RTX 5090 (id=4) intentionally has stock_quantity = 1, and Monitor (id=3) has 0
-- so Saga Rollback ("Out of Stock") can be triggered effortlessly in demos!
INSERT INTO inventory (product_id, stock_quantity, reserved_quantity, version) VALUES
(1, 25, 0, 1),
(2, 14, 0, 1),
(3, 0, 0, 1),
(4, 1, 0, 1),
(5, 40, 0, 1),
(6, 10, 0, 1);

USE order_db;

INSERT INTO users (name, email, password_hash) VALUES
('Alex Mercer', 'alex@mini-amazon.dev', '$2b$12$demo_hashed_password_placeholder');

INSERT INTO carts (user_id) VALUES (1);
