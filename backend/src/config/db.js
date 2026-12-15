const mongoose = require('mongoose');

async function connectDB() {
    try {
        const conn = await mongoose.connect(process.env.MONGODB_URI);
        console.log(`MongoDB connected: ${conn.connection.host}`);
        return conn;
    } catch(error) {
        throw new Error(`MongoDB connection failed: ${error.message}`);
    }
}

module.exports = connectDB;