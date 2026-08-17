const express = require('express');
const { getHealthStatus } = require('../controllers/healthController');

const router = express.Router();

/**
 * GET /api/health - Health check endpoint
 */
router.get('/health', getHealthStatus);

module.exports = router;
