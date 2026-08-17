const express = require('express');
const {
  requestWithdrawal,
  getMyWithdrawals,
} = require('../controllers/withdrawalController');
const { createWithdrawalValidator } = require('../validators/withdrawalValidator');
const validate = require('../middlewares/validationMiddleware');
const { protect, requireRole } = require('../middlewares/authMiddleware');

const router = express.Router();

// Enforce authentication & Creator role for creator withdrawal endpoints
router.use(protect, requireRole('creator'));

/**
 * @route   POST /api/v1/withdrawals
 * @desc    Submit a withdrawal request for raised credits (Min 200 credits, 20 credits = $1 USD)
 * @access  Private (Creator)
 */
router.post('/', createWithdrawalValidator, validate, requestWithdrawal);

/**
 * @route   GET /api/v1/withdrawals/my-withdrawals
 * @desc    Get logged-in Creator's withdrawal request history
 * @access  Private (Creator)
 */
router.get('/my-withdrawals', getMyWithdrawals);
router.get('/my', getMyWithdrawals);

module.exports = router;
