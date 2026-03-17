const { pool } = require('../config/database');
const fs = require('fs');
const path = require('path');

// Get all products with filters
const getAllProducts = async (req, res) => {
    try {
        const { 
            category_id, 
            search, 
            sort_by = 'created_at', 
            sort_order = 'DESC',
            page = 1, 
            limit = 20 
        } = req.query;

        let sql = `
            SELECT p.*, c.name as category_name 
            FROM products p 
            LEFT JOIN categories c ON p.category_id = c.id 
            WHERE 1=1
        `;
        let countSql = 'SELECT COUNT(*) as total FROM products p WHERE 1=1';
        const params = [];
        const countParams = [];

        // Filter by category
        if (category_id) {
            sql += ' AND p.category_id = ?';
            countSql += ' AND p.category_id = ?';
            params.push(category_id);
            countParams.push(category_id);
        }

        // Search by name or description
        if (search) {
            sql += ' AND (p.name LIKE ? OR p.description LIKE ?)';
            countSql += ' AND (p.name LIKE ? OR p.description LIKE ?)';
            params.push(`%${search}%`, `%${search}%`);
            countParams.push(`%${search}%`, `%${search}%`);
        }

        // Sorting
        const allowedSortFields = ['name', 'price', 'created_at', 'stock'];
        const sortField = allowedSortFields.includes(sort_by) ? sort_by : 'created_at';
        const sortDir = sort_order.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
        sql += ` ORDER BY p.${sortField} ${sortDir}`;

        // Pagination
        const offset = (parseInt(page) - 1) * parseInt(limit);
        sql += ' LIMIT ? OFFSET ?';
        params.push(parseInt(limit), offset);

        // Execute queries
        const [products] = await pool.execute(sql, params);
        const [countResult] = await pool.execute(countSql, countParams);
        const total = countResult[0].total;

        res.json({
            success: true,
            data: {
                products,
                pagination: {
                    page: parseInt(page),
                    limit: parseInt(limit),
                    total,
                    totalPages: Math.ceil(total / parseInt(limit))
                }
            }
        });

    } catch (error) {
        console.error('Get products error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching products.'
        });
    }
};

// Get single product by ID
const getProductById = async (req, res) => {
    try {
        const { id } = req.params;

        const [products] = await pool.execute(
            `SELECT p.*, c.name as category_name 
             FROM products p 
             LEFT JOIN categories c ON p.category_id = c.id 
             WHERE p.id = ?`,
            [id]
        );

        if (products.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Product not found'
            });
        }

        // Get related products (same category)
        const [relatedProducts] = await pool.execute(
            `SELECT id, name, price, original_price, discount, image_url 
             FROM products 
             WHERE category_id = ? AND id != ? 
             LIMIT 4`,
            [products[0].category_id, id]
        );

        res.json({
            success: true,
            data: {
                product: products[0],
                relatedProducts
            }
        });

    } catch (error) {
        console.error('Get product error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching product.'
        });
    }
};

// Create new product (Admin only)
const createProduct = async (req, res) => {
    try {
        const { 
            category_id, 
            name, 
            description, 
            price, 
            original_price, 
            discount, 
            stock 
        } = req.body;

        // Validation
        if (!category_id || !name || !price || !original_price) {
            return res.status(400).json({
                success: false,
                message: 'Please provide all required fields: category_id, name, price, original_price'
            });
        }

        // Validate category exists
        const [categories] = await pool.execute(
            'SELECT id FROM categories WHERE id = ?',
            [category_id]
        );

        if (categories.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid category ID'
            });
        }

        // Handle image upload
        let image_url = req.body.image_url || null;
        if (req.file) {
            image_url = `/uploads/products/${req.file.filename}`;
        }

        // Calculate discount if not provided
        let productDiscount = discount;
        if (!productDiscount && original_price > price) {
            productDiscount = Math.round(((original_price - price) / original_price) * 100);
        }

        const [result] = await pool.execute(
            `INSERT INTO products (category_id, name, description, price, original_price, discount, stock, image_url) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [category_id, name, description || '', price, original_price, productDiscount || 0, stock || 0, image_url]
        );

        const [newProduct] = await pool.execute(
            'SELECT * FROM products WHERE id = ?',
            [result.insertId]
        );

        res.status(201).json({
            success: true,
            message: 'Product created successfully',
            data: { product: newProduct[0] }
        });

    } catch (error) {
        console.error('Create product error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error creating product.'
        });
    }
};

// Update product (Admin only)
const updateProduct = async (req, res) => {
    try {
        const { id } = req.params;
        const { 
            category_id, 
            name, 
            description, 
            price, 
            original_price, 
            discount, 
            stock 
        } = req.body;

        // Check if product exists
        const [existingProducts] = await pool.execute(
            'SELECT * FROM products WHERE id = ?',
            [id]
        );

        if (existingProducts.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Product not found'
            });
        }

        const existingProduct = existingProducts[0];

        // Build update query
        const updates = [];
        const values = [];

        if (category_id !== undefined) {
            updates.push('category_id = ?');
            values.push(category_id);
        }
        if (name !== undefined) {
            updates.push('name = ?');
            values.push(name);
        }
        if (description !== undefined) {
            updates.push('description = ?');
            values.push(description);
        }
        if (price !== undefined) {
            updates.push('price = ?');
            values.push(price);
        }
        if (original_price !== undefined) {
            updates.push('original_price = ?');
            values.push(original_price);
        }
        if (stock !== undefined) {
            updates.push('stock = ?');
            values.push(stock);
        }

        // Handle image upload
        if (req.file) {
            // Delete old image if exists
            if (existingProduct.image_url && existingProduct.image_url.startsWith('/uploads/')) {
                const oldImagePath = path.join(__dirname, '..', existingProduct.image_url);
                if (fs.existsSync(oldImagePath)) {
                    fs.unlinkSync(oldImagePath);
                }
            }
            updates.push('image_url = ?');
            values.push(`/uploads/products/${req.file.filename}`);
        } else if (req.body.image_url !== undefined) {
            updates.push('image_url = ?');
            values.push(req.body.image_url);
        }

        // Recalculate discount if price changed
        const newPrice = price !== undefined ? price : existingProduct.price;
        const newOriginalPrice = original_price !== undefined ? original_price : existingProduct.original_price;
        if (price !== undefined || original_price !== undefined) {
            const newDiscount = Math.round(((newOriginalPrice - newPrice) / newOriginalPrice) * 100);
            updates.push('discount = ?');
            values.push(newDiscount > 0 ? newDiscount : 0);
        } else if (discount !== undefined) {
            updates.push('discount = ?');
            values.push(discount);
        }

        if (updates.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'No fields to update'
            });
        }

        values.push(id);

        await pool.execute(
            `UPDATE products SET ${updates.join(', ')} WHERE id = ?`,
            values
        );

        const [updatedProduct] = await pool.execute(
            'SELECT * FROM products WHERE id = ?',
            [id]
        );

        res.json({
            success: true,
            message: 'Product updated successfully',
            data: { product: updatedProduct[0] }
        });

    } catch (error) {
        console.error('Update product error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error updating product.'
        });
    }
};

// Delete product (Admin only)
const deleteProduct = async (req, res) => {
    try {
        const { id } = req.params;

        // Check if product exists
        const [existingProducts] = await pool.execute(
            'SELECT * FROM products WHERE id = ?',
            [id]
        );

        if (existingProducts.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Product not found'
            });
        }

        const product = existingProducts[0];

        // Delete product image if exists
        if (product.image_url && product.image_url.startsWith('/uploads/')) {
            const imagePath = path.join(__dirname, '..', product.image_url);
            if (fs.existsSync(imagePath)) {
                fs.unlinkSync(imagePath);
            }
        }

        await pool.execute('DELETE FROM products WHERE id = ?', [id]);

        res.json({
            success: true,
            message: 'Product deleted successfully'
        });

    } catch (error) {
        console.error('Delete product error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error deleting product.'
        });
    }
};

module.exports = {
    getAllProducts,
    getProductById,
    createProduct,
    updateProduct,
    deleteProduct
};
