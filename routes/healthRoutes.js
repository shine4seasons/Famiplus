const express = require('express');
const mongoose = require('mongoose');

function createHealthRoutes({ getGfs }) {
    const router = express.Router();

    router.get('/health', (req, res) => {
        const mongoReady = mongoose.connection.readyState === 1;
        const fileStorageReady = Boolean(getGfs());
        const healthy = mongoReady && fileStorageReady;

        res.status(healthy ? 200 : 503).json({
            status: healthy ? 'ok' : 'starting',
            mongoReady,
            fileStorageReady,
            uptimeSeconds: Math.round(process.uptime())
        });
    });

    return router;
}

module.exports = createHealthRoutes;
