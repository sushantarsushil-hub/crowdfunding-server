const AppError = require('../utils/AppError');

/**
 * Centralized Express Error Handling Middleware
 *
 * Handles all error types:
 * - AppError (operational, trusted errors from business logic)
 * - Mongoose CastError (invalid ObjectId)
 * - Mongoose ValidationError (schema validation failures)
 * - Mongoose duplicate key errors (code 11000)
 * - JWT/Authentication errors (JsonWebTokenError, TokenExpiredError)
 * - Stripe errors (StripeError, StripeSignatureVerificationError)
 * - Rate limit errors (429)
 * - Unknown/unhandled errors (500)
 *
 * Production mode:
 * - Never exposes stack traces
 * - Never exposes MongoDB internals
 * - Never exposes secrets
 * - Logs detailed errors server-side only
 */

// --- Error Transformer Functions ---

/**
 * Mongoose CastError → 400 (invalid ObjectId, path, etc.)
 */
const handleCastErrorDB = (err) => {
  const message = `Invalid value for ${err.path}: "${err.value}".`;
  return new AppError(message, 400);
};

/**
 * Mongoose duplicate key error (code 11000) → 409
 */
const handleDuplicateFieldsDB = (err) => {
  const field = Object.keys(err.keyValue || {})[0] || 'field';
  const value = err.keyValue ? err.keyValue[field] : 'unknown';
  const message = `Duplicate value for "${field}": "${value}". This value is already in use.`;
  const appErr = new AppError(message, 409);
  appErr.errors = [{ field, message }];
  return appErr;
};

/**
 * Mongoose ValidationError → 422 (schema validation failures)
 */
const handleValidationErrorDB = (err) => {
  const errors = Object.values(err.errors).map((el) => ({
    field: el.path,
    message: el.message,
    value: el.value,
  }));
  const message = `Validation failed: ${errors.map((e) => e.message).join('. ')}`;
  const appErr = new AppError(message, 422);
  appErr.errors = errors;
  return appErr;
};

/**
 * JWT invalid token → 401
 */
const handleJWTError = () => {
  return new AppError('Invalid authentication token. Please log in again.', 401);
};

/**
 * JWT expired token → 401
 */
const handleJWTExpiredError = () => {
  return new AppError('Your authentication token has expired. Please log in again.', 401);
};

/**
 * Stripe API errors → appropriate status code
 */
const handleStripeError = (err) => {
  const statusCode = err.statusCode || 402;
  // Never expose raw Stripe error details in production
  const safeMessage = err.type === 'StripeSignatureVerificationError'
    ? 'Webhook signature verification failed.'
    : 'Payment processing error. Please try again or contact support.';
  return new AppError(safeMessage, statusCode);
};

// --- Development Error Response ---
const sendErrorDev = (err, res) => {
  // Log detailed stack trace to server terminal only
  if (err.stack) {
    console.error('⚠️ [DEV STACK TRACE]:', err.stack);
  }

  return res.status(err.statusCode).json({
    success: false,
    message: err.message,
    errors: err.errors || [],
    error: {
      statusCode: err.statusCode,
      status: err.status,
      message: err.message,
      ...(err.errors && { details: err.errors }),
    },
  });
};

// --- Production Error Response ---
const sendErrorProd = (err, res) => {
  // Operational, trusted errors: send message to client
  if (err.isOperational) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      errors: err.errors || [],
    });
  }

  // Programming or unknown errors: don't leak details
  console.error('❌ UNEXPECTED ERROR:', err);
  return res.status(500).json({
    success: false,
    message: 'An unexpected internal server error occurred. Please try again later.',
    errors: [],
  });
};

// --- Global Error Handler Middleware ---
const globalErrorHandler = (err, req, res, next) => {
  let error = { ...err, message: err.message, name: err.name, statusCode: err.statusCode, isOperational: err.isOperational };

  // Transform known error types into safe AppError instances across all environments
  if (err.name === 'CastError') {
    error = handleCastErrorDB(err);
  } else if (err.code === 11000) {
    error = handleDuplicateFieldsDB(err);
  } else if (err.name === 'ValidationError') {
    error = handleValidationErrorDB(err);
  } else if (err.name === 'JsonWebTokenError') {
    error = handleJWTError();
  } else if (err.name === 'TokenExpiredError') {
    error = handleJWTExpiredError();
  } else if (err.type && err.type.startsWith('Stripe')) {
    error = handleStripeError(err);
  }

  error.statusCode = error.statusCode || 500;
  error.status = error.status || 'error';

  // Log all errors server-side in any environment
  if (error.statusCode >= 500) {
    console.error(`❌ [${new Date().toISOString()}] ${req.method} ${req.originalUrl} → ${error.statusCode}:`, error.message);
    if (process.env.NODE_ENV !== 'production' && err.stack) {
      console.error(err.stack);
    }
  }

  if (process.env.NODE_ENV === 'development') {
    return sendErrorDev(error, res);
  }

  return sendErrorProd(error, res);
};

module.exports = globalErrorHandler;
