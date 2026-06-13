const mongoose = require('mongoose');

function connectDatabase() {
    return mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/your_database_name', {
        useNewUrlParser: true,
        useUnifiedTopology: true
    });
}

module.exports = connectDatabase;
