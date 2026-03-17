-- Sasti Shopping Database Schema
-- Run this in phpMyAdmin to create all required tables

-- Create database (if not exists)
CREATE DATABASE IF NOT EXISTS sasti_shopping CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE sasti_shopping;

-- Users Table
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    phone VARCHAR(20) NOT NULL,
    password VARCHAR(255) NOT NULL,
    role ENUM('user', 'admin') DEFAULT 'user',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Categories Table
CREATE TABLE IF NOT EXISTS categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    image_url VARCHAR(255) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Products Table
CREATE TABLE IF NOT EXISTS products (
    id INT AUTO_INCREMENT PRIMARY KEY,
    category_id INT NOT NULL,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    price DECIMAL(10, 2) NOT NULL,
    original_price DECIMAL(10, 2) NOT NULL,
    discount INT DEFAULT 0,
    stock INT DEFAULT 0,
    image_url VARCHAR(255) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Cart Table
CREATE TABLE IF NOT EXISTS cart (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    product_id INT NOT NULL,
    quantity INT NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    UNIQUE KEY unique_cart_item (user_id, product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Orders Table
CREATE TABLE IF NOT EXISTS orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    total_amount DECIMAL(10, 2) NOT NULL,
    status ENUM('Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled') DEFAULT 'Pending',
    payment_method VARCHAR(50) DEFAULT 'Cash on Delivery',
    address TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Order Items Table
CREATE TABLE IF NOT EXISTS order_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL,
    product_id INT NOT NULL,
    quantity INT NOT NULL,
    price DECIMAL(10, 2) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Insert Sample Admin User (password: admin123)
-- Note: In production, use properly hashed password
INSERT INTO users (name, email, phone, password, role) VALUES 
('Admin User', 'admin@sastishopping.com', '03001234567', '$2a$10$YourHashedPasswordHere', 'admin')
ON DUPLICATE KEY UPDATE email = email;

-- Insert Sample Categories
INSERT INTO categories (name, image_url) VALUES
('Electronics', 'https://images.unsplash.com/photo-1498049860654-af1a5c5668ba?w=200'),
('Fashion', 'https://images.unsplash.com/photo-1445205170230-053b83016050?w=200'),
('Home & Living', 'https://images.unsplash.com/photo-1484101403633-562f891dc89a?w=200'),
('Beauty', 'https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=200'),
('Sports', 'https://images.unsplash.com/photo-1517649763962-0c623066013b?w=200'),
('Books', 'https://images.unsplash.com/photo-1495446815901-a7297e633e8d?w=200')
ON DUPLICATE KEY UPDATE name = name;

-- Insert Sample Products
INSERT INTO products (category_id, name, description, price, original_price, discount, stock, image_url) VALUES
(1, 'Wireless Bluetooth Headphones', 'Premium quality wireless headphones with noise cancellation', 2999, 4999, 40, 50, 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400'),
(1, 'Smart Watch Pro', 'Feature-rich smartwatch with health tracking', 4999, 7999, 37, 30, 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=400'),
(2, 'Men\'s Casual Shirt', 'Comfortable cotton casual shirt for daily wear', 1299, 2499, 48, 100, 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=400'),
(2, 'Women\'s Summer Dress', 'Elegant summer dress with floral print', 1999, 3499, 43, 75, 'https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=400'),
(3, 'Modern Table Lamp', 'Stylish LED table lamp for home decor', 1499, 2499, 40, 60, 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=400'),
(4, 'Face Cream Set', 'Premium skincare set with natural ingredients', 999, 1999, 50, 80, 'https://images.unsplash.com/photo-1570194065650-d99fb4b38b15?w=400'),
(5, 'Yoga Mat', 'Non-slip exercise yoga mat with carrying strap', 799, 1499, 47, 120, 'https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=400'),
(6, 'Bestseller Novel Collection', 'Set of 3 bestselling fiction novels', 1299, 2299, 43, 40, 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=400');

-- Create indexes for better performance
CREATE INDEX idx_products_category ON products(category_id);
CREATE INDEX idx_cart_user ON cart(user_id);
CREATE INDEX idx_orders_user ON orders(user_id);
CREATE INDEX idx_order_items_order ON order_items(order_id);
