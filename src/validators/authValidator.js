const { body } = require('express-validator');

const registerValidator = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters'),
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please enter a valid email address')
    .normalizeEmail(),
  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain at least one uppercase letter, one lowercase letter, and one number'),
  body('role')
    .trim()
    .notEmpty()
    .withMessage('Role is required')
    .custom((value) => {
      if (value === 'admin') {
        throw new Error('Admin role cannot be selected during public registration');
      }
      if (!['supporter', 'creator'].includes(value)) {
        throw new Error('Role must be either supporter or creator');
      }
      return true;
    }),
  body('photoUrl')
    .optional({ checkFalsy: true })
    .isURL()
    .withMessage('Photo URL must be a valid URL string'),
];

const loginValidator = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please enter a valid email address')
    .normalizeEmail(),
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
];

const googleAuthValidator = [
  body('idToken')
    .trim()
    .notEmpty()
    .withMessage('Google ID token is required'),
  body('role')
    .optional()
    .custom((value) => {
      if (value === 'admin') {
        throw new Error('Admin role cannot be requested via Google authentication');
      }
      if (!['supporter', 'creator'].includes(value)) {
        throw new Error('Role must be either supporter or creator');
      }
      return true;
    }),
];

module.exports = {
  registerValidator,
  loginValidator,
  googleAuthValidator,
};
