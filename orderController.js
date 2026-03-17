const { pool, beginTransaction } = require('../config/database');

// Place new order
const placeOrder = async (req, res) => {
    let connection;
    try {
        const userId = req.user.id;
        const { address, payment_method = 'Cash on Delivery' } = req.body;

        // Validation
        if (!address) {
            return res.status(400).json({
                success: false,
                message: 'Please provide delivery address'
            });
        }

        // Start transaction
        connection = await beginTransaction();

        // Get cart items
        const [cartItems] = await connection.execute(
            `SELECT c.id, c.quantity, c.product_id,
                    p.name, p.price, p.stock
             FROM cart c
             JOIN products p ON c.product_id = p.id
             WHERE c.user_id = ? FOR UPDATE`,
            [userId]
        );

        if (cartItems.length === 0) {
            await connection.rollback();
            connection.release();
            return res.status(400).json({
                success: false,
                message: 'Your cart is empty'
            });
        }

        // Validate stock and calculate total
        let totalAmount = 0;
        for (const item of cartItems) {
            if (item.stock < item.quantity) {
                await connection.rollback();
                connection.release();
                return res.status(400).json({
                    success: false,
                    message: `Insufficient stock for ${item.name}. Only ${item.stock} available.`
                });
            }
            totalAmount += item.price * item.quantity;
        }

        // Create order
        const [orderResult] = await connection.execute(
            'INSERT INTO orders (user_id, total_amount, status, payment_method, address) VALUES (?, ?, ?, ?, ?)',
            [userId, totalAmount, 'Pending', payment_method, address]
        );

        const orderId = orderResult.insertId;

        // Create order items and update stock
        for (const item of cartItems) {
            // Insert order item
            await connection.execute(
                'INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)',
                [orderId, item.product_id, item.quantity, item.price]
            );

            // Update product stock
            await connection.execute(
                'UPDATE products SET stock = stock - ? WHERE id = ?',
                [item.quantity, item.product_id]
            );
        }

        // Clear user's cart
        await connection.execute('DELETE FROM cart WHERE user_id = ?', [userId]);

        // Commit transaction
        await connection.commit();
        connection.release();

        // Fetch created order with items
        const [orders] = await pool.execute(
            `SELECT o.*, u.name as user_name, u.email as user_email
             FROM orders o
             JOIN users u ON o.user_id = u.id
             WHERE o.id = ?`,
            [orderId]
        );

        const [orderItems] = await pool.execute(
            `SELECT oi.*, p.name as product_name, p.image_url
             FROM order_items oi
             JOIN products p ON oi.product_id = p.id
             WHERE oi.order_id = ?`,
            [orderId]
        );

        res.status(201).json({
            success: true,
            message: 'Order placed successfully',
            data: {
                order: {
                    ...orders[0],
                    items: orderItems
                }
            }
        });

    } catch (error) {
        if (connection) {
            await connection.rollback();
            connection.release();
        }
        console.error('Place order error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error placing order.'
        });
    }
};

// Get user's orders
const getMyOrders = async (req, res) => {
    try {
        const userId = req.user.id;
        const { page = 1, limit = 10 } = req.query;

        const offset = (parseInt(page) - 1) * parseInt(limit);

        // Get orders with item count
        const [orders] = await pool.execute(
            `SELECT o.*, 
                    (SELECT COUNT(*) FROM order_items WHERE order_id = o.id) as item_count
             FROM orders o
             WHERE o.user_id = ?
             ORDER BY o.created_at DESC
             LIMIT ? OFFSET ?`,
            [userId, parseInt(limit), offset]
        );

        // Get total count
        const [countResult] = await pool.execute(
            'SELECT COUNT(*) as total FROM orders WHERE user_id = ?',
            [userId]
        );

        res.json({
            success: true,
            data: {
                orders,
                pagination: {
                    page: parseInt(page),
                    limit: parseInt(limit),
                    total: countResult[0].total,
                    totalPages: Math.ceil(countResult[0].total / parseInt(limit))
                }
            }
        });

    } catch (error) {
        console.error('Get my orders error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching orders.'
        });
    }
};

// Get order details
const getOrderById = async (req, res) => {
    try {
        const userId = req.user.id;
        const userRole = req.user.role;
        const { id } = req.params;

        // Build query based on user role
        let orderQuery = `
            SELECT o.*, u.name as user_name, u.email as user_email, u.phone as user_phone
            FROM orders o
            JOIN users u ON o.user_id = u.id
            WHERE o.id = ?
        `;
        const queryParams = [id];

        // If not admin, only show user's own orders
        if (userRole !== 'admin') {
            orderQuery += ' AND o.user_id = ?';
            queryParams.push(userId);
        }

        const [orders] = await pool.execute(orderQuery, queryParams);

        if (orders.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Order not found'
            });
        }

        // Get order items
        const [orderItems] = await pool.execute(
            `SELECT oi.*, p.name as product_name, p.image_url
             FROM order_items oi
             JOIN products p ON oi.product_id = p.id
             WHERE oi.order_id = ?`,
            [id]
        );

        res.json({
            success: true,
            data: {
                order: {
                    ...orders[0],
                    items: orderItems
                }
            }
        });

    } catch (error) {
        console.error('Get order error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching order details.'
        });
    }
};

// Get all orders (Admin only)
const getAllOrders = async (req, res) => {
    try {
        const { 
            status, 
            page = 1, 
            limit = 20,
            sort_by = 'created_at',
            sort_order = 'DESC'
        } = req.query;

        let sql = `
            SELECT o.*, u.name as user_name, u.email as user_email,
                   (SELECT COUNT(*) FROM order_items WHERE order_id = o.id) as item_count
            FROM orders o
            JOIN users u ON o.user_id = u.id
            WHERE 1=1
        `;
        let countSql = 'SELECT COUNT(*) as total FROM orders WHERE 1=1';
        const params = [];
        const countParams = [];

        // Filter by status
        if (status) {
            sql += ' AND o.status = ?';
            countSql += ' AND status = ?';
            params.push(status);
            countParams.push(status);
        }

        // Sorting
        const allowedSortFields = ['created_at', 'total_amount', 'status'];
        const sortField = allowedSortFields.includes(sort_by) ? sort_by : 'created_at';
        const sortDir = sort_order.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
        sql += ` ORDER BY o.${sortField} ${sortDir}`;

        // Pagination
        const offset = (parseInt(page) - 1) * parseInt(limit);
        sql += ' LIMIT ? OFFSET ?';
        params.push(parseInt(limit), offset);

        const [orders] = await pool.execute(sql, params);
        const [countResult] = await pool.execute(countSql, countParams);

        res.json({
            success: true,
            data: {
                orders,
                pagination: {
                    page: parseInt(page),
                    limit: parseInt(limit),
                    total: countResult[0].total,
                    totalPages: Math.ceil(countResult[0].total / parseInt(limit))
                }
            }
        });

    } catch (error) {
        console.error('Get all orders error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching orders.'
        });
    }
};

// Update order status (Admin only)
const updateOrderStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        // Validation
        const validStatuses = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
        if (!status || !validStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`
            });
        }

        // Check if order exists
        const [existingOrders] = await pool.execute(
            'SELECT * FROM orders WHERE id = ?',
            [id]
        );

        if (existingOrders.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Order not found'
            });
        }

        const order = existingOrders[0];

        // If cancelling order, restore stock
        if (status === 'Cancelled' && order.status !== 'Cancelled') {
            const [orderItems] = await pool.execute(
                'SELECT product_id, quantity FROM order_items WHERE order_id = ?',
                [id]
            );

            for (const item of orderItems) {
                await pool.execute(
                    'UPDATE products SET stock = stock + ? WHERE id = ?',
                    [item.quantity, item.product_id]
                );
            }
        }

        // Update status
        await pool.execute(
            'UPDATE orders SET status = ? WHERE id = ?',
            [status, id]
        );

        res.json({
            success: true,
            message: 'Order status updated successfully',
            data: { order_id: parseInt(id), status }
        });

    } catch (error) {
        console.error('Update order status error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error updating order status.'
        });
    }
};

// Get order statistics (Admin only)
const getOrderStats = async (req, res) => {
    try {
        // Total orders
        const [totalOrders] = await pool.execute('SELECT COUNT(*) as count FROM orders');
        
        // Orders by status
        const [statusCounts] = await pool.execute(
            'SELECT status, COUNT(*) as count FROM orders GROUP BY status'
        );
        
        // Total revenue
        const [revenue] = await pool.execute(
            'SELECT SUM(total_amount) as total FROM orders WHERE status != "Cancelled"'
        );
        
        // Today's orders
        const [todayOrders] = await pool.execute(
            'SELECT COUNT(*) as count, SUM(total_amount) as revenue FROM orders WHERE DATE(created_at) = CURDATE()'
        );

        res.json({
            success: true,
            data: {
                totalOrders: totalOrders[0].count,
                statusBreakdown: statusCounts,
                totalRevenue: revenue[0].total || 0,
                todayOrders: todayOrders[0].count || 0,
                todayRevenue: todayOrders[0].revenue || 0
            }
        });

    } catch (error) {
        console.error('Get order stats error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching order statistics.'
        });
    }
};

module.exports = {
    placeOrder,
    getMyOrders,
    getOrderById,
    getAllOrders,
    updateOrderStatus,
    getOrderStats
};
