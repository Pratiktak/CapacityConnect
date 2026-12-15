const mongoose = require('mongoose');

async function connectDB() {
    try {
        const conn = await mongoose.connect(process.env.MONGODB_URI);
        console.log(`MongoDB connected: ${conn.connection.host}`);
    } catch(error) {
        console.log(`MongoDB connection Error: ${error}`);
    }
}

module.exports = connectDB;