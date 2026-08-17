const AppError = require('../utils/AppError');

/**
 * Role Middleware: Enforces server-side authorization based strictly on req.user.role
 */
const requireRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(`Forbidden. Access restricted to authorized roles [${allowedRoles.join(', ')}].`, 403)
      );
    }
    next();
  };
};

const requireRole = (role) => requireRoles(role);

module.exports = {
  requireRole,
  requireRoles,
  authorize: requireRoles,
};
