const dotenv = require('dotenv');
const mongoose = require('mongoose');
const logger = require('./utils/logger');

// Handle uncaught exceptions synchronously before anything else
process.on('uncaughtException', (err) => {
  logger.error('UNCAUGHT EXCEPTION! 💥 Initiating shutdown...', {
    name: err.name,
    message: err.message,
  });
  if (process.env.NODE_ENV !== 'production') {
    console.error(err.stack);
  }
  process.exit(1);
});

// Load environment variables from .env file
dotenv.config();

const app = require('./app');
const connectDB = require('./config/db');
const seedAdminUser = require('./config/seedAdmin');
const seedCampaigns = require('./config/seedCampaigns');

const PORT = process.env.PORT || 5000;

let server;

// Start HTTP Server
server = app.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`, {
    environment: process.env.NODE_ENV || 'development',
    port: PORT,
  });
});

// Connect to MongoDB Atlas / Local instance asynchronously
connectDB()
  .then(async () => {
    logger.info('Database connection initialized successfully.');
    await seedAdminUser();
    await seedCampaigns();
  })
  .catch((err) => {
    logger.warn(`Database connection warning (${err.message}). Server is listening on port ${PORT}.`);
  });

let isShuttingDown = false;

// Graceful shutdown helper
const gracefulShutdown = async (signal, exitCode = 0) => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info(`Received ${signal}. Initiating graceful shutdown...`);

  // Timeout safeguard to force exit if shutdown hangs longer than 10 seconds
  const forceExitTimeout = setTimeout(() => {
    logger.error('Forced shutdown timeout reached (10s). Exiting process now.');
    process.exit(1);
  }, 10000);

  try {
    // 1) Stop accepting new HTTP requests
    if (server) {
      await new Promise((resolve) => {
        server.close(() => {
          logger.info('HTTP server closed. No longer accepting new connections.');
          resolve();
        });
      });
    }

    // 2) Close MongoDB connection cleanly
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close(false);
      logger.info('MongoDB connection closed cleanly.');
    }

    clearTimeout(forceExitTimeout);
    logger.info('Graceful shutdown completed successfully. Exiting.');
    process.exit(exitCode);
  } catch (shutdownErr) {
    logger.error(`Error during graceful shutdown: ${shutdownErr.message}`);
    clearTimeout(forceExitTimeout);
    process.exit(1);
  }
};

// Handle unhandled promise rejections safely
process.on('unhandledRejection', (err) => {
  logger.error('UNHANDLED REJECTION! 💥 Initiating graceful shutdown...', {
    name: err ? err.name : 'UnknownError',
    message: err ? err.message : String(err),
  });
  if (process.env.NODE_ENV !== 'production' && err && err.stack) {
    console.error(err.stack);
  }
  gracefulShutdown('unhandledRejection', 1);
});

// Handle OS shutdown signals
process.on('SIGTERM', () => gracefulShutdown('SIGTERM', 0));
process.on('SIGINT', () => gracefulShutdown('SIGINT', 0));

module.exports = { server, gracefulShutdown };
