const mongoose = require('mongoose');
const catchAsync = require('../utils/catchAsync');

/**
 * GET /api/health - Production health check endpoint.
 * Returns API status, database connection status, environment, and timestamp.
 * Strictly avoids exposing secrets, credentials, internal stack traces, or infrastructure details.
 */
const getHealthStatus = catchAsync(async (req, res) => {
  const dbState = mongoose.connection.readyState;
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };

  const isDbConnected = dbState === 1;
  const isHealthy = isDbConnected;
  const statusCode = isHealthy ? 200 : 503;

  const healthData = {
    success: isHealthy,
    status: isHealthy ? 'ok' : 'degraded',
    api: {
      status: isHealthy ? 'UP' : 'DEGRADED',
      environment: process.env.NODE_ENV || 'development',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
    },
    database: {
      status: states[dbState] || 'unknown',
      connected: isDbConnected,
    },
  };

  return res.status(statusCode).json(healthData);
});

module.exports = {
  getHealthStatus,
};
