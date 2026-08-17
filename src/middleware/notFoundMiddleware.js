const AppError = require('../utils/AppError');

/**
 * Middleware to catch 404 routes that are not defined in the router.
 */
const notFoundHandler = (req, res, next) => {
  next(new AppError(`Can't find ${req.originalUrl} on this server!`, 404));
};

module.exports = notFoundHandler;
