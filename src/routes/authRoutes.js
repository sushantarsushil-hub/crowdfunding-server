const express = require('express');
const {
  register,
  login,
  googleAuth,
  getMe,
  logout,
} = require('../controllers/authController');
const {
  registerValidator,
  loginValidator,
  googleAuthValidator,
} = require('../validators/authValidator');
const validate = require('../middlewares/validationMiddleware');
const { protect } = require('../middlewares/authMiddleware');

const router = express.Router();

/**
 * @route   POST /api/v1/auth/register
 * @desc    Register new Supporter (50 credits) or Creator (20 credits). Admin public registration forbidden.
 * @access  Public
 */
router.post('/register', registerValidator, validate, register);

/**
 * @route   POST /api/v1/auth/login
 * @desc    Authenticate email and password
 * @access  Public
 */
router.post('/login', loginValidator, validate, login);

/**
 * @route   POST /api/v1/auth/google
 * @desc    Google OAuth sign-in / registration
 * @access  Public
 */
router.post('/google', googleAuthValidator, validate, googleAuth);

/**
 * @route   GET /api/v1/auth/me
 * @desc    Session retrieval / Get current authenticated user profile & credit balances
 * @access  Private (Authenticated)
 */
router.get('/me', protect, getMe);

/**
 * @route   POST /api/v1/auth/logout
 * @desc    Terminate session and clear access cookies
 * @access  Public / Private
 */
router.post('/logout', logout);

module.exports = router;
