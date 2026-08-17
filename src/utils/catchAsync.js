/**
 * Wraps asynchronous middleware and controller functions to pass unhandled promises to next().
 * @param {Function} fn - Async controller/middleware function
 */
const catchAsync = (fn) => {
  return (req, res, next) => {
    return fn(req, res, next).catch(next);
  };
};

module.exports = catchAsync;
