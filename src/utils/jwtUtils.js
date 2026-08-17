const jwt = require('jsonwebtoken');
const AppError = require('./AppError');

/**
 * Generate a JWT access token for an authenticated user.
 * Token payload only includes non-sensitive claims: id, email, role.
 */
const generateToken = (user) => {
  const payload = {
    id: user._id,
    email: user.email,
    role: user.role,
  };

  const secret = process.env.JWT_SECRET || 'fallback_development_jwt_secret_32chars';
  const expiresIn = process.env.JWT_EXPIRES_IN || '15m';

  return jwt.sign(payload, secret, { expiresIn });
};

/**
 * Verify a JWT access token signature and expiration.
 */
const verifyToken = (token) => {
  const secret = process.env.JWT_SECRET || 'fallback_development_jwt_secret_32chars';
  try {
    return jwt.verify(token, secret);
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new AppError('Your token has expired! Please log in again.', 401);
    }
    throw new AppError('Invalid token. Please log in again!', 401);
  }
};

module.exports = {
  generateToken,
  verifyToken,
};
