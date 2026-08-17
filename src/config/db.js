const mongoose = require('mongoose');
const dns = require('dns');

/**
 * Helper to mask sensitive credentials in MongoDB URI for safe logging
 */
const sanitizeUri = (uri) => {
  if (!uri) return 'undefined';
  return uri.replace(/\/\/(.*):(.*)@/, '//***:***@');
};

/**
 * Establishes a reusable, secure connection to MongoDB Atlas using process.env.MONGODB_URI.
 */
const connectDB = async () => {
  const mongoUri = process.env.MONGODB_URI;

  if (!mongoUri || mongoUri.includes('<username>') || mongoUri.includes('<password>')) {
    console.warn('⚠️ MONGODB_URI environment variable is missing or contains default placeholders.');
  }

  const options = {
    serverSelectionTimeoutMS: 8000, // Timeout after 8s instead of 30s
    socketTimeoutMS: 45000, // Close sockets after 45s of inactivity
    autoIndex: true, // Automatically build Mongoose schema indexes
  };

  try {
    // Attempt connection with primary MONGODB_URI
    if (mongoUri && !mongoUri.includes('<username>')) {
      try {
        const conn = await mongoose.connect(mongoUri, options);
        console.log(`✅ MongoDB Atlas Connected: ${conn.connection.host} [DB: ${conn.connection.name}]`);
        return conn;
      } catch (atlasError) {
        console.error(`❌ MongoDB Atlas Direct Connection Warning (${sanitizeUri(mongoUri)}): ${atlasError.message}`);
        
        // DNS SRV fallback check for Windows environment DNS issues
        if (atlasError.message.includes('ECONNREFUSED') || atlasError.message.includes('ENOTFOUND') || atlasError.message.includes('querySrv')) {
          try {
            console.log('🌐 Retrying MongoDB Atlas connection using Google/Cloudflare public DNS servers...');
            dns.setServers(['8.8.8.8', '1.1.1.1']);
            const conn = await mongoose.connect(mongoUri, options);
            console.log(`✅ MongoDB Atlas Connected via Public DNS: ${conn.connection.host} [DB: ${conn.connection.name}]`);
            return conn;
          } catch (dnsRetryErr) {
            console.error(`❌ MongoDB Atlas Public DNS Retry Error: ${dnsRetryErr.message}`);
          }
        }
      }
    }

    // Fallback for local development if MONGODB_URI is not reachable or not provided
    console.log('🔄 Starting MongoMemoryServer for isolated development/testing...');
    const { MongoMemoryServer } = require('mongodb-memory-server');
    const mongod = await MongoMemoryServer.create();
    const devUri = mongod.getUri();
    const conn = await mongoose.connect(devUri, options);
    console.log(`✅ Development In-Memory MongoDB Connected: ${conn.connection.host}`);
    return conn;
  } catch (err) {
    console.error(`💥 Fatal MongoDB Connection Error: ${err.message}`);
    // Return null or throw error to let server start safely with connection error handling
    return null;
  }
};

// Listen for database connection events
mongoose.connection.on('disconnected', () => {
  console.warn('⚠️ MongoDB connection lost. Reconnecting...');
});

mongoose.connection.on('error', (err) => {
  console.error(`❌ Mongoose Connection Event Error: ${err.message}`);
});

module.exports = connectDB;
