const { pool } = require('../config/database');

// Get all categories
const getAllCategories = async (req, res) => {
    try {
        const [categories] = await pool.execute(
            'SELECT * FROM categories ORDER BY name ASC'
        );

        res.json({
            success: true,
            data: { categories }
        });

    } catch (error) {
        console.error('Get categories error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching categories.'
        });
    }
};

// Get single category by ID
const getCategoryById = async (req, res) => {
    try {
        const { id } = req.params;

        const [categories] = await pool.execute(
            'SELECT * FROM categories WHERE id = ?',
            [id]
        );

        if (categories.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Category not found'
            });
        }

        // Get products count in this category
        const [productCount] = await pool.execute(
            'SELECT COUNT(*) as count FROM products WHERE category_id = ?',
            [id]
        );

        res.json({
            success: true,
            data: { 
                category: categories[0],
                productCount: productCount[0].count
            }
        });

    } catch (error) {
        console.error('Get category error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching category.'
        });
    }
};

// Create new category (Admin only)
const createCategory = async (req, res) => {
    try {
        const { name, image_url } = req.body;

        // Validation
        if (!name) {
            return res.status(400).json({
                success: false,
                message: 'Please provide category name'
            });
        }

        // Check if category name already exists
        const [existingCategories] = await pool.execute(
            'SELECT id FROM categories WHERE name = ?',
            [name]
        );

        if (existingCategories.length > 0) {
            return res.status(409).json({
                success: false,
                message: 'Category with this name already exists'
            });
        }

        const [result] = await pool.execute(
            'INSERT INTO categories (name, image_url) VALUES (?, ?)',
            [name, image_url || null]
        );

        const [newCategory] = await pool.execute(
            'SELECT * FROM categories WHERE id = ?',
            [result.insertId]
        );

        res.status(201).json({
            success: true,
            message: 'Category created successfully',
            data: { category: newCategory[0] }
        });

    } catch (error) {
        console.error('Create category error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error creating category.'
        });
    }
};

// Update category (Admin only)
const updateCategory = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, image_url } = req.body;

        // Check if category exists
        const [existingCategories] = await pool.execute(
            'SELECT * FROM categories WHERE id = ?',
            [id]
        );

        if (existingCategories.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Category not found'
            });
        }

        // Build update query
        const updates = [];
        const values = [];

        if (name !== undefined) {
            // Check if new name already exists (excluding current category)
            const [nameCheck] = await pool.execute(
                'SELECT id FROM categories WHERE name = ? AND id != ?',
                [name, id]
            );
            
            if (nameCheck.length > 0) {
                return res.status(409).json({
                    success: false,
                    message: 'Category with this name already exists'
                });
            }
            
            updates.push('name = ?');
            values.push(name);
        }

        if (image_url !== undefined) {
            updates.push('image_url = ?');
            values.push(image_url);
        }

        if (updates.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'No fields to update'
            });
        }

        values.push(id);

        await pool.execute(
            `UPDATE categories SET ${updates.join(', ')} WHERE id = ?`,
            values
        );

        const [updatedCategory] = await pool.execute(
            'SELECT * FROM categories WHERE id = ?',
            [id]
        );

        res.json({
            success: true,
            message: 'Category updated successfully',
            data: { category: updatedCategory[0] }
        });

    } catch (error) {
        console.error('Update category error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error updating category.'
        });
    }
};

// Delete category (Admin only)
const deleteCategory = async (req, res) => {
    try {
        const { id } = req.params;

        // Check if category exists
        const [existingCategories] = await pool.execute(
            'SELECT * FROM categories WHERE id = ?',
            [id]
        );

        if (existingCategories.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Category not found'
            });
        }

        // Check if category has products
        const [productCount] = await pool.execute(
            'SELECT COUNT(*) as count FROM products WHERE category_id = ?',
            [id]
        );

        if (productCount[0].count > 0) {
            return res.status(400).json({
                success: false,
                message: 'Cannot delete category with existing products. Please delete or reassign products first.'
            });
        }

        await pool.execute('DELETE FROM categories WHERE id = ?', [id]);

        res.json({
            success: true,
            message: 'Category deleted successfully'
        });

    } catch (error) {
        console.error('Delete category error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error deleting category.'
        });
    }
};

module.exports = {
    getAllCategories,
    getCategoryById,
    createCategory,
    updateCategory,
    deleteCategory
};
