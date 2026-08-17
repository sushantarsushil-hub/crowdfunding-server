const express = require('express');
const {
  getPendingContributions,
  approveContribution,
  rejectContribution,
} = require('../controllers/creatorContributionController');
const { rejectContributionValidator } = require('../validators/contributionValidator');
const validate = require('../middlewares/validationMiddleware');
const { protect, requireRole } = require('../middlewares/authMiddleware');

const router = express.Router();

// Enforce authentication & Creator role for all creator endpoints
router.use(protect, requireRole('creator'));

/**
 * @route   GET /api/creator/contributions/pending
 * @desc    List all pending contributions for Creator's campaigns
 * @access  Private (Creator)
 */
router.get('/contributions/pending', getPendingContributions);

/**
 * @route   PATCH /api/creator/contributions/:id/approve
 * @desc    Approve a pending contribution
 * @access  Private (Creator)
 */
router.patch('/contributions/:id/approve', approveContribution);

/**
 * @route   PATCH /api/creator/contributions/:id/reject
 * @desc    Reject a pending contribution (Refunds credits)
 * @access  Private (Creator)
 */
router.patch('/contributions/:id/reject', rejectContributionValidator, validate, rejectContribution);

module.exports = router;
