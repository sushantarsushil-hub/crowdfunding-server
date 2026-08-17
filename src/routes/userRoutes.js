const express = require('express');
const { getMe, updateMe, getMyCredits } = require('../controllers/userController');
const { protect } = require('../middlewares/authMiddleware');

const router = express.Router();

// All user endpoints require authentication
router.use(protect);

/**
 * @route   GET /api/v1/users/me
 * @desc    Get logged-in user profile (name, email, profile_image, role, credits, raised_credits)
 * @access  Private
 */
router.get('/me', getMe);
router.get('/profile', getMe);

/**
 * @route   PATCH /api/v1/users/me
 * @desc    Update user profile (name, photoUrl). Rejects attempts to alter role, credits, or raised credits.
 * @access  Private
 */
router.patch('/me', updateMe);

/**
 * @route   GET /api/v1/users/me/credits
 * @desc    Get user credit balances
 * @access  Private
 */
router.get('/me/credits', getMyCredits);

module.exports = router;
