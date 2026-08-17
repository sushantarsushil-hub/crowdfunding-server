const jwt = require('jsonwebtoken');
const authConfig = require('../config/auth');
const User = require('../models/User');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');

/**
 * Authentication Middleware
 * Validates Better Auth / JWT bearer tokens and attaches verified user entity to req.user.
 */
const protect = catchAsync(async (req, res, next) => {
  let token;

  // 1) Extract Bearer token from Authorization header or HTTP-Only cookie
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies && req.cookies.jwt) {
    token = req.cookies.jwt;
  }

  // Reject unauthenticated requests
  if (!token || token === 'null' || token === 'undefined') {
    return next(new AppError('Authentication required. Please log in to access this resource.', 401));
  }

  try {
    // 2) Verify token signature using JWT_SECRET
    const decoded = jwt.verify(token, authConfig.jwt.secret);

    // 3) Load authenticated user identity from MongoDB
    const currentUser = await User.findById(decoded.id);
    if (!currentUser) {
      return next(new AppError('The user account associated with this token no longer exists.', 401));
    }

    // Attach verified user identity to request object
    req.user = currentUser;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(new AppError('Authentication session has expired. Please log in again.', 401));
    }
    if (err.name === 'JsonWebTokenError') {
      return next(new AppError('Invalid authentication token signature.', 401));
    }
    return next(new AppError('Authentication failed due to malformed credentials.', 401));
  }
});

/**
 * Variadic Role Middleware: Restricts access to one or more permitted roles
 * @param {...String} roles - Allowed roles ('supporter', 'creator', 'admin')
 */
const requireRoles = (...roles) => {
  return (req, res, next) => {
    // Identity must come strictly from verified req.user (Never trust req.body.role, req.body.email, or req.body.userId)
    if (!req.user || !roles.includes(req.user.role)) {
      return next(
        new AppError(`Forbidden. Access restricted to authorized roles [${roles.join(', ')}].`, 403)
      );
    }
    next();
  };
};

/**
 * Single Role Convenience Helper Middlewares
 */
const requireRole = (role) => requireRoles(role);

module.exports = {
  protect,
  requireAuth: protect,
  requireRoles,
  requireRole,
  authorize: requireRoles,
};
