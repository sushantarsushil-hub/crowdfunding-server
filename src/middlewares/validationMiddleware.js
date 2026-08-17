const { validationResult } = require('express-validator');
const AppError = require('../utils/AppError');

/**
 * Middleware to check express-validator validation results.
 * Returns errors in the consistent format: { success: false, message, errors: [...] }
 */
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const errorDetails = errors.array().map((err) => ({
      field: err.path || err.param,
      message: err.msg,
    }));
    const message = errorDetails.map((e) => e.message).join('; ');
    const appErr = new AppError(message, 422);
    appErr.errors = errorDetails;
    return next(appErr);
  }
  next();
};

module.exports = validate;
