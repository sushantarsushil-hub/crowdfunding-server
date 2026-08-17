const rateLimit = require('express-rate-limit');

/**
 * Standard API rate limiter
 */
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      statusCode: 429,
      message: 'Too many requests from this IP, please try again in 15 minutes.',
    },
  },
});

/**
 * Strict auth endpoint rate limiter
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      statusCode: 429,
      message: 'Too many authentication attempts, please try again after 15 minutes.',
    },
  },
});

module.exports = {
  apiLimiter,
  authLimiter,
};
