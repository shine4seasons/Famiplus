function createCorsOptions() {
    const allowedOrigin = process.env.CORS_ORIGIN;

    if (!allowedOrigin) {
        return {
            credentials: true
        };
    }

    return {
        origin: allowedOrigin,
        credentials: true
    };
}

module.exports = createCorsOptions;
