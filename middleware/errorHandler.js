function errorHandler(err, req, res, next) {
    console.error('Unhandled request error:', err);
    const statusCode = err.statusCode || err.status || 500;
    res.status(statusCode).json({
        message: statusCode === 500 ? 'Internal server error' : err.message
    });
}

function notFoundHandler(req, res) {
    res.status(404).json({ message: 'Route not found' });
}

module.exports = {
    errorHandler,
    notFoundHandler
};
