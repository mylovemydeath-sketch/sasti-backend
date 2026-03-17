const csv = require('csv-parser');
const fs = require('fs');
const path = require('path');
const { pool } = require('../config/database');

// CSV Import for Products
const importProductsCSV = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'Please upload a CSV file'
            });
        }

        const results = [];
        const errors = [];
        const filePath = req.file.path;

        // Read and parse CSV
        const stream = fs.createReadStream(filePath)
            .pipe(csv());

        for await (const row of stream) {
            results.push(row);
        }

        // Delete uploaded file after parsing
        fs.unlinkSync(filePath);

        if (results.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'CSV file is empty or invalid'
            });
        }

        // Validate and process each row
        const validProducts = [];
        const requiredFields = ['name', 'category_id', 'price', 'original_price'];

        for (let i = 0; i < results.length; i++) {
            const row = results[i];
            const rowNum = i + 2; // +2 because CSV row 1 is header

            // Check required fields
            const missingFields = requiredFields.filter(field => !row[field] || row[field].toString().trim() === '');
            
            if (missingFields.length > 0) {
                errors.push({
                    row: rowNum,
                    data: row,
                    error: `Missing required fields: ${missingFields.join(', ')}`
                });
                continue;
            }

            // Validate category_id exists
            const categoryId = parseInt(row.category_id);
            if (isNaN(categoryId)) {
                errors.push({
                    row: rowNum,
                    data: row,
                    error: 'Invalid category_id. Must be a number.'
                });
                continue;
            }

            // Validate price fields
            const price = parseFloat(row.price);
            const originalPrice = parseFloat(row.original_price);

            if (isNaN(price) || price <= 0) {
                errors.push({
                    row: rowNum,
                    data: row,
                    error: 'Invalid price. Must be a positive number.'
                });
                continue;
            }

            if (isNaN(originalPrice) || originalPrice <= 0) {
                errors.push({
                    row: rowNum,
                    data: row,
                    error: 'Invalid original_price. Must be a positive number.'
                });
                continue;
            }

            // Validate stock if provided
            let stock = 0;
            if (row.stock) {
                stock = parseInt(row.stock);
                if (isNaN(stock) || stock < 0) {
                    errors.push({
                        row: rowNum,
                        data: row,
                        error: 'Invalid stock. Must be a non-negative number.'
                    });
                    continue;
                }
            }

            // Calculate discount
            let discount = 0;
            if (row.discount) {
                discount = parseInt(row.discount);
                if (isNaN(discount) || discount < 0 || discount > 100) {
                    discount = Math.round(((originalPrice - price) / originalPrice) * 100);
                }
            } else {
                discount = Math.round(((originalPrice - price) / originalPrice) * 100);
            }

            validProducts.push({
                category_id: categoryId,
                name: row.name.trim(),
                description: row.description ? row.description.trim() : '',
                price: price,
                original_price: originalPrice,
                discount: discount > 0 ? discount : 0,
                stock: stock,
                image_url: row.image_url ? row.image_url.trim() : null
            });
        }

        // Insert valid products into database
        let insertedCount = 0;
        const failedInserts = [];

        for (let i = 0; i < validProducts.length; i++) {
            const product = validProducts[i];
            try {
                // Check if category exists
                const [categories] = await pool.execute(
                    'SELECT id FROM categories WHERE id = ?',
                    [product.category_id]
                );

                if (categories.length === 0) {
                    failedInserts.push({
                        row: errors.length + i + 2,
                        data: product,
                        error: `Category with ID ${product.category_id} does not exist`
                    });
                    continue;
                }

                await pool.execute(
                    `INSERT INTO products (category_id, name, description, price, original_price, discount, stock, image_url) 
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        product.category_id,
                        product.name,
                        product.description,
                        product.price,
                        product.original_price,
                        product.discount,
                        product.stock,
                        product.image_url
                    ]
                );
                insertedCount++;

            } catch (dbError) {
                failedInserts.push({
                    row: errors.length + i + 2,
                    data: product,
                    error: dbError.message
                });
            }
        }

        res.json({
            success: true,
            message: 'CSV import completed',
            data: {
                totalRows: results.length,
                validationErrors: errors.length,
                insertedSuccessfully: insertedCount,
                failedInserts: failedInserts.length,
                errors: [...errors, ...failedInserts].slice(0, 50) // Limit errors returned
            }
        });

    } catch (error) {
        console.error('CSV import error:', error);
        
        // Clean up uploaded file if exists
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }

        res.status(500).json({
            success: false,
            message: 'Server error processing CSV file.'
        });
    }
};

// Preview CSV before import
const previewCSV = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'Please upload a CSV file'
            });
        }

        const results = [];
        const filePath = req.file.path;
        const previewLimit = 10;

        // Read and parse CSV
        const stream = fs.createReadStream(filePath)
            .pipe(csv());

        let count = 0;
        for await (const row of stream) {
            if (count < previewLimit) {
                results.push(row);
            }
            count++;
        }

        // Don't delete file yet - will be used for actual import
        // Store file path in session or return it for subsequent import call

        res.json({
            success: true,
            data: {
                totalRows: count,
                previewRows: results,
                columns: Object.keys(results[0] || {})
            }
        });

    } catch (error) {
        console.error('CSV preview error:', error);
        
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }

        res.status(500).json({
            success: false,
            message: 'Server error previewing CSV file.'
        });
    }
};

// Download sample CSV template
const downloadSampleCSV = (req, res) => {
    const sampleData = `name,category_id,description,price,original_price,discount,stock,image_url
Wireless Bluetooth Headphones,1,Premium wireless headphones with noise cancellation,2999,4999,40,50,https://example.com/headphones.jpg
Smart Watch Pro,1,Feature-rich smartwatch with health tracking,4999,7999,37,30,https://example.com/watch.jpg
Men's Casual Shirt,2,Comfortable cotton shirt for daily wear,1299,2499,48,100,https://example.com/shirt.jpg
Women's Summer Dress,2,Elegant summer dress with floral print,1999,3499,43,75,https://example.com/dress.jpg`;

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=sample-products.csv');
    res.send(sampleData);
};

module.exports = {
    importProductsCSV,
    previewCSV,
    downloadSampleCSV
};
