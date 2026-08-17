/**
 * Consistent JSON response utility functions.
 *
 * Success response format:
 * {
 *   success: true,
 *   message: "...",
 *   data: { ... }
 * }
 *
 * Error response format:
 * {
 *   success: false,
 *   message: "...",
 *   errors: [...]
 * }
 */

/**
 * Send a success response.
 * @param {object} res - Express response object
 * @param {number} statusCode - HTTP status code (200, 201, etc.)
 * @param {string} message - Human-readable success message
 * @param {object|null} data - Response payload data
 * @param {object|null} pagination - Optional pagination metadata
 */
const sendSuccess = (res, statusCode = 200, message = 'Success', data = null, pagination = null) => {
  const response = {
    success: true,
    message,
  };

  // Merge data fields into the response body (flat structure for backward compat)
  if (data !== null && typeof data === 'object') {
    Object.assign(response, { data });
  }

  if (pagination !== null) {
    response.pagination = pagination;
  }

  return res.status(statusCode).json(response);
};

/**
 * Send an error response.
 * @param {object} res - Express response object
 * @param {number} statusCode - HTTP status code (400, 401, 403, 404, etc.)
 * @param {string} message - Human-readable error message
 * @param {Array} errors - Optional array of detailed error objects
 */
const sendError = (res, statusCode = 500, message = 'Internal Server Error', errors = []) => {
  const response = {
    success: false,
    message,
    errors: Array.isArray(errors) ? errors : [],
  };
  return res.status(statusCode).json(response);
};

module.exports = {
  sendSuccess,
  sendError,
};
