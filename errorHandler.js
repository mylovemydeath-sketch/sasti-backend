const errorHandler = (err, req, res, next) => {
    console.error('Error:', err);

    // Default error values
    let statusCode = err.statusCode || 500;
    let message = err.message || 'Internal Server Error';
    let errors = err.errors || null;

    // Handle specific error types
    
    // MySQL errors
    if (err.code === 'ER_DUP_ENTRY') {
        statusCode = 409;
        message = 'Duplicate entry. This record already exists.';
    }
    
    if (err.code === 'ER_NO_REFERENCED_ROW') {
        statusCode = 400;
        message = 'Referenced record not found.';
    }

    if (err.code === 'ER_BAD_FIELD_ERROR') {
        statusCode = 400;
        message = 'Invalid field in query.';
    }

    // JWT errors
    if (err.name === 'JsonWebTokenError') {
        statusCode = 401;
        message = 'Invalid token.';
    }

    if (err.name === 'TokenExpiredError') {
        statusCode = 401;
        message = 'Token expired.';
    }

    // Multer errors
    if (err.code === 'LIMIT_FILE_SIZE') {
        statusCode = 400;
        message = 'File too large.';
    }

    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        statusCode = 400;
        message = 'Unexpected field name in file upload.';
    }

    // Validation errors
    if (err.name === 'ValidationError') {
        statusCode = 400;
        message = 'Validation failed.';
        errors = Object.values(err.errors).map(e => e.message);
    }

    // Send error response
    res.status(statusCode).json({
        success: false,
        message: message,
        errors: errors,
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    });
};

// 404 Not Found handler
const notFoundHandler = (req, res) => {
    res.status(404).json({
        success: false,
        message: `Route ${req.originalUrl} not found.`
    });
};

module.exports = {
    errorHandler,
    notFoundHandler
};
