require('dotenv').config(); // Load environment variables from .env
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const session = require('express-session');
const { isAuthenticated, isAdmin } = require('./middleware/auth');
const createCorsOptions = require('./config/cors');
const connectDatabase = require('./config/database');
const createSessionOptions = require('./config/session');
const createUploadConfig = require('./config/upload');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const securityHeaders = require('./middleware/securityHeaders');
const createViewLocalsMiddleware = require('./middleware/viewLocals');
const authRoutes = require('./routes/authRoutes');
const accountRoutes = require('./routes/accountRoutes');
const permissionRoutes = require('./routes/permissionRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const createProjectRoutes = require('./routes/projectRoutes');
const createFileRoutes = require('./routes/fileRoutes');
const createHealthRoutes = require('./routes/healthRoutes');
const createViewRoutes = require('./routes/viewRoutes');

const app = express();
const PORT = process.env.PORT || 3000;
const { upload, uploadSingle, uploadRoot } = createUploadConfig(__dirname);

// Configure EJS
app.set('view engine', 'ejs');
app.disable('x-powered-by');
app.use(securityHeaders);

// Serve static files
app.use(express.static('public'));
app.use('/uploads', express.static(uploadRoot));

// Configure session middleware
app.use(session(createSessionOptions()));
app.use(createViewLocalsMiddleware());

connectDatabase().then(() => {
    console.log('Connected to MongoDB');
}).catch((error) => {
    console.error('Error connecting to MongoDB:', error);
    process.exit(1);
});

// Add GridFS configuration after mongoose connection
const { GridFSBucket } = require('mongodb');
let gfs;

mongoose.connection.once('open', () => {
    gfs = new GridFSBucket(mongoose.connection.db, {
        bucketName: 'uploads'
    });
    console.log('GridFS connected');
});

// Middleware
app.use(cors(createCorsOptions()));
app.use(express.json({ limit: process.env.JSON_BODY_LIMIT || '1mb' }));
app.use(createHealthRoutes({ getGfs: () => gfs }));
app.use(authRoutes);
app.use(accountRoutes);
app.use(permissionRoutes);
app.use(categoryRoutes);
app.use(createProjectRoutes({ getGfs: () => gfs }));
app.use(createFileRoutes({
    getGfs: () => gfs,
    upload,
    uploadSingle
}));
app.use(createViewRoutes({ getGfs: () => gfs }));

const apiRoutes = require("./routes/api");
app.use("/api", isAuthenticated, isAdmin, apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Server is running on http://localhost:${PORT}`);
    });
}

module.exports = app;
