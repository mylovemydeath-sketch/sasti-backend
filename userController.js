const { pool } = require('../config/database');
const bcrypt = require('bcryptjs');

// Get all users (Admin only)
const getAllUsers = async (req, res) => {
    try {
        const { page = 1, limit = 20, search } = req.query;

        let sql = `
            SELECT id, name, email, phone, role, created_at,
                   (SELECT COUNT(*) FROM orders WHERE user_id = users.id) as order_count
            FROM users
            WHERE 1=1
        `;
        let countSql = 'SELECT COUNT(*) as total FROM users WHERE 1=1';
        const params = [];
        const countParams = [];

        // Search by name or email
        if (search) {
            sql += ' AND (name LIKE ? OR email LIKE ?)';
            countSql += ' AND (name LIKE ? OR email LIKE ?)';
            params.push(`%${search}%`, `%${search}%`);
            countParams.push(`%${search}%`, `%${search}%`);
        }

        // Exclude current admin from list (optional)
        // sql += ' AND id != ?';
        // params.push(req.user.id);

        sql += ' ORDER BY created_at DESC';

        // Pagination
        const offset = (parseInt(page) - 1) * parseInt(limit);
        sql += ' LIMIT ? OFFSET ?';
        params.push(parseInt(limit), offset);

        const [users] = await pool.execute(sql, params);
        const [countResult] = await pool.execute(countSql, countParams);

        res.json({
            success: true,
            data: {
                users,
                pagination: {
                    page: parseInt(page),
                    limit: parseInt(limit),
                    total: countResult[0].total,
                    totalPages: Math.ceil(countResult[0].total / parseInt(limit))
                }
            }
        });

    } catch (error) {
        console.error('Get users error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching users.'
        });
    }
};

// Get single user by ID (Admin only)
const getUserById = async (req, res) => {
    try {
        const { id } = req.params;

        const [users] = await pool.execute(
            'SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?',
            [id]
        );

        if (users.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Get user's order history
        const [orders] = await pool.execute(
            `SELECT id, total_amount, status, payment_method, created_at
             FROM orders
             WHERE user_id = ?
             ORDER BY created_at DESC
             LIMIT 10`,
            [id]
        );

        // Get order statistics
        const [orderStats] = await pool.execute(
            `SELECT 
                COUNT(*) as total_orders,
                SUM(CASE WHEN status != 'Cancelled' THEN total_amount ELSE 0 END) as total_spent
             FROM orders
             WHERE user_id = ?`,
            [id]
        );

        res.json({
            success: true,
            data: {
                user: users[0],
                orders,
                statistics: orderStats[0]
            }
        });

    } catch (error) {
        console.error('Get user error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching user.'
        });
    }
};

// Create new user (Admin only)
const createUser = async (req, res) => {
    try {
        const { name, email, phone, password, role = 'user' } = req.body;

        // Validation
        if (!name || !email || !phone || !password) {
            return res.status(400).json({
                success: false,
                message: 'Please provide all required fields: name, email, phone, password'
            });
        }

        // Email validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return res.status(400).json({
                success: false,
                message: 'Please provide a valid email address'
            });
        }

        // Password validation
        if (password.length < 6) {
            return res.status(400).json({
                success: false,
                message: 'Password must be at least 6 characters long'
            });
        }

        // Check if email exists
        const [existingUsers] = await pool.execute(
            'SELECT id FROM users WHERE email = ?',
            [email]
        );

        if (existingUsers.length > 0) {
            return res.status(409).json({
                success: false,
                message: 'Email already registered'
            });
        }

        // Hash password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const [result] = await pool.execute(
            'INSERT INTO users (name, email, phone, password, role) VALUES (?, ?, ?, ?, ?)',
            [name, email, phone, hashedPassword, role]
        );

        const [newUser] = await pool.execute(
            'SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?',
            [result.insertId]
        );

        res.status(201).json({
            success: true,
            message: 'User created successfully',
            data: { user: newUser[0] }
        });

    } catch (error) {
        console.error('Create user error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error creating user.'
        });
    }
};

// Update user (Admin only)
const updateUser = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, phone, role } = req.body;

        // Check if user exists
        const [existingUsers] = await pool.execute(
            'SELECT * FROM users WHERE id = ?',
            [id]
        );

        if (existingUsers.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Prevent changing own role (optional safety)
        if (parseInt(id) === req.user.id && role && role !== req.user.role) {
            return res.status(400).json({
                success: false,
                message: 'Cannot change your own role'
            });
        }

        // Build update query
        const updates = [];
        const values = [];

        if (name !== undefined) {
            updates.push('name = ?');
            values.push(name);
        }

        if (phone !== undefined) {
            updates.push('phone = ?');
            values.push(phone);
        }

        if (role !== undefined) {
            updates.push('role = ?');
            values.push(role);
        }

        if (updates.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'No fields to update'
            });
        }

        values.push(id);

        await pool.execute(
            `UPDATE users SET ${updates.join(', ')} WHERE id = ?`,
            values
        );

        const [updatedUser] = await pool.execute(
            'SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?',
            [id]
        );

        res.json({
            success: true,
            message: 'User updated successfully',
            data: { user: updatedUser[0] }
        });

    } catch (error) {
        console.error('Update user error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error updating user.'
        });
    }
};

// Delete user (Admin only)
const deleteUser = async (req, res) => {
    try {
        const { id } = req.params;

        // Prevent self-deletion
        if (parseInt(id) === req.user.id) {
            return res.status(400).json({
                success: false,
                message: 'Cannot delete your own account'
            });
        }

        // Check if user exists
        const [existingUsers] = await pool.execute(
            'SELECT * FROM users WHERE id = ?',
            [id]
        );

        if (existingUsers.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Check if user has orders
        const [orderCount] = await pool.execute(
            'SELECT COUNT(*) as count FROM orders WHERE user_id = ?',
            [id]
        );

        if (orderCount[0].count > 0) {
            return res.status(400).json({
                success: false,
                message: 'Cannot delete user with existing orders'
            });
        }

        await pool.execute('DELETE FROM users WHERE id = ?', [id]);

        res.json({
            success: true,
            message: 'User deleted successfully'
        });

    } catch (error) {
        console.error('Delete user error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error deleting user.'
        });
    }
};

// Get dashboard statistics (Admin only)
const getDashboardStats = async (req, res) => {
    try {
        // Total users
        const [userStats] = await pool.execute(`
            SELECT 
                COUNT(*) as total_users,
                SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) as admin_count,
                SUM(CASE WHEN role = 'user' THEN 1 ELSE 0 END) as user_count,
                SUM(CASE WHEN DATE(created_at) = CURDATE() THEN 1 ELSE 0 END) as new_users_today
            FROM users
        `);

        // Total orders and revenue
        const [orderStats] = await pool.execute(`
            SELECT 
                COUNT(*) as total_orders,
                SUM(CASE WHEN status != 'Cancelled' THEN total_amount ELSE 0 END) as total_revenue,
                SUM(CASE WHEN DATE(created_at) = CURDATE() THEN 1 ELSE 0 END) as orders_today,
                SUM(CASE WHEN DATE(created_at) = CURDATE() AND status != 'Cancelled' THEN total_amount ELSE 0 END) as revenue_today
            FROM orders
        `);

        // Total products
        const [productStats] = await pool.execute(`
            SELECT 
                COUNT(*) as total_products,
                SUM(CASE WHEN stock = 0 THEN 1 ELSE 0 END) as out_of_stock,
                SUM(CASE WHEN stock < 10 AND stock > 0 THEN 1 ELSE 0 END) as low_stock
            FROM products
        `);

        // Recent orders
        const [recentOrders] = await pool.execute(`
            SELECT o.id, o.total_amount, o.status, o.created_at, u.name as user_name
            FROM orders o
            JOIN users u ON o.user_id = u.id
            ORDER BY o.created_at DESC
            LIMIT 5
        `);

        // Top selling products
        const [topProducts] = await pool.execute(`
            SELECT 
                p.id, 
                p.name, 
                p.image_url,
                SUM(oi.quantity) as total_sold
            FROM order_items oi
            JOIN products p ON oi.product_id = p.id
            JOIN orders o ON oi.order_id = o.id
            WHERE o.status != 'Cancelled'
            GROUP BY p.id
            ORDER BY total_sold DESC
            LIMIT 5
        `);

        res.json({
            success: true,
            data: {
                users: userStats[0],
                orders: orderStats[0],
                products: productStats[0],
                recentOrders,
                topProducts
            }
        });

    } catch (error) {
        console.error('Get dashboard stats error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching dashboard statistics.'
        });
    }
};

module.exports = {
    getAllUsers,
    getUserById,
    createUser,
    updateUser,
    deleteUser,
    getDashboardStats
};
