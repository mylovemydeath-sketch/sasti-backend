const { pool, beginTransaction } = require('../config/database');

// Get user's cart
const getCart = async (req, res) => {
    try {
        const userId = req.user.id;

        const [cartItems] = await pool.execute(
            `SELECT c.id, c.quantity, c.product_id,
                    p.name, p.price, p.original_price, p.discount, p.stock, p.image_url
             FROM cart c
             JOIN products p ON c.product_id = p.id
             WHERE c.user_id = ?
             ORDER BY c.created_at DESC`,
            [userId]
        );

        // Calculate cart totals
        const subtotal = cartItems.reduce((sum, item) => {
            return sum + (item.price * item.quantity);
        }, 0);

        const totalItems = cartItems.reduce((sum, item) => sum + item.quantity, 0);

        res.json({
            success: true,
            data: {
                items: cartItems,
                summary: {
                    totalItems,
                    subtotal,
                    deliveryCharges: subtotal > 2000 ? 0 : 150,
                    total: subtotal + (subtotal > 2000 ? 0 : 150)
                }
            }
        });

    } catch (error) {
        console.error('Get cart error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching cart.'
        });
    }
};

// Add item to cart
const addToCart = async (req, res) => {
    try {
        const userId = req.user.id;
        const { product_id, quantity = 1 } = req.body;

        // Validation
        if (!product_id) {
            return res.status(400).json({
                success: false,
                message: 'Please provide product_id'
            });
        }

        if (quantity < 1) {
            return res.status(400).json({
                success: false,
                message: 'Quantity must be at least 1'
            });
        }

        // Check if product exists and has stock
        const [products] = await pool.execute(
            'SELECT id, name, price, stock FROM products WHERE id = ?',
            [product_id]
        );

        if (products.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Product not found'
            });
        }

        const product = products[0];

        if (product.stock < quantity) {
            return res.status(400).json({
                success: false,
                message: `Only ${product.stock} items available in stock`
            });
        }

        // Check if item already in cart
        const [existingItems] = await pool.execute(
            'SELECT id, quantity FROM cart WHERE user_id = ? AND product_id = ?',
            [userId, product_id]
        );

        if (existingItems.length > 0) {
            // Update quantity
            const newQuantity = existingItems[0].quantity + parseInt(quantity);
            
            if (newQuantity > product.stock) {
                return res.status(400).json({
                    success: false,
                    message: `Cannot add more. Only ${product.stock} items available.`
                });
            }

            await pool.execute(
                'UPDATE cart SET quantity = ? WHERE id = ?',
                [newQuantity, existingItems[0].id]
            );
        } else {
            // Add new item
            await pool.execute(
                'INSERT INTO cart (user_id, product_id, quantity) VALUES (?, ?, ?)',
                [userId, product_id, quantity]
            );
        }

        // Get updated cart
        const [cartItems] = await pool.execute(
            `SELECT c.id, c.quantity, c.product_id,
                    p.name, p.price, p.original_price, p.discount, p.stock, p.image_url
             FROM cart c
             JOIN products p ON c.product_id = p.id
             WHERE c.user_id = ?`,
            [userId]
        );

        res.json({
            success: true,
            message: 'Item added to cart successfully',
            data: { items: cartItems }
        });

    } catch (error) {
        console.error('Add to cart error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error adding to cart.'
        });
    }
};

// Update cart item quantity
const updateCartItem = async (req, res) => {
    try {
        const userId = req.user.id;
        const { cart_item_id, quantity } = req.body;

        // Validation
        if (!cart_item_id || quantity === undefined) {
            return res.status(400).json({
                success: false,
                message: 'Please provide cart_item_id and quantity'
            });
        }

        if (quantity < 1) {
            return res.status(400).json({
                success: false,
                message: 'Quantity must be at least 1'
            });
        }

        // Check if cart item exists and belongs to user
        const [cartItems] = await pool.execute(
            `SELECT c.id, c.product_id, p.stock, p.name
             FROM cart c
             JOIN products p ON c.product_id = p.id
             WHERE c.id = ? AND c.user_id = ?`,
            [cart_item_id, userId]
        );

        if (cartItems.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Cart item not found'
            });
        }

        const cartItem = cartItems[0];

        // Check stock
        if (quantity > cartItem.stock) {
            return res.status(400).json({
                success: false,
                message: `Only ${cartItem.stock} items available in stock`
            });
        }

        // Update quantity
        await pool.execute(
            'UPDATE cart SET quantity = ? WHERE id = ?',
            [quantity, cart_item_id]
        );

        res.json({
            success: true,
            message: 'Cart updated successfully'
        });

    } catch (error) {
        console.error('Update cart error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error updating cart.'
        });
    }
};

// Remove item from cart
const removeFromCart = async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;

        // Check if cart item exists and belongs to user
        const [cartItems] = await pool.execute(
            'SELECT id FROM cart WHERE id = ? AND user_id = ?',
            [id, userId]
        );

        if (cartItems.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Cart item not found'
            });
        }

        await pool.execute('DELETE FROM cart WHERE id = ?', [id]);

        res.json({
            success: true,
            message: 'Item removed from cart'
        });

    } catch (error) {
        console.error('Remove from cart error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error removing from cart.'
        });
    }
};

// Clear entire cart
const clearCart = async (req, res) => {
    try {
        const userId = req.user.id;

        await pool.execute('DELETE FROM cart WHERE user_id = ?', [userId]);

        res.json({
            success: true,
            message: 'Cart cleared successfully'
        });

    } catch (error) {
        console.error('Clear cart error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error clearing cart.'
        });
    }
};

module.exports = {
    getCart,
    addToCart,
    updateCartItem,
    removeFromCart,
    clearCart
};
