const express = require('express');
const {
  createContribution,
  getMyContributions,
  getPendingContributionsForCreator,
  approveContribution,
  rejectContribution,
} = require('../controllers/contributionController');
const { createContributionValidator } = require('../validators/contributionValidator');
const validate = require('../middlewares/validationMiddleware');
const { protect, requireRole } = require('../middlewares/authMiddleware');

const router = express.Router();

// Enforce authentication for all contribution endpoints
router.use(protect);

/**
 * @route   POST /api/v1/contributions
 * @desc    Submit a contribution to an approved campaign (Deducts credits, sets status: "pending")
 * @access  Private (Supporter)
 */
router.post('/', requireRole('supporter'), createContributionValidator, validate, createContribution);

/**
 * @route   GET /api/v1/contributions/my-contributions
 * @route   GET /api/v1/contributions/my
 * @desc    Get contribution history of logged-in Supporter
 * @access  Private (Supporter)
 */
router.get('/my-contributions', requireRole('supporter'), getMyContributions);
router.get('/my', requireRole('supporter'), getMyContributions);

/**
 * @route   GET /api/v1/contributions/creator/pending
 * @desc    Get pending contributions for Creator's campaigns
 * @access  Private (Creator)
 */
router.get('/creator/pending', requireRole('creator'), getPendingContributionsForCreator);

/**
 * @route   PATCH /api/v1/contributions/:id/approve
 * @desc    Creator approves a pending contribution (increases campaign.amountRaised & creator.raisedCredits)
 * @access  Private (Creator)
 */
router.patch('/:id/approve', requireRole('creator'), approveContribution);

/**
 * @route   PATCH /api/v1/contributions/:id/reject
 * @desc    Creator rejects a pending contribution (refunds supporter credits)
 * @access  Private (Creator)
 */
router.patch('/:id/reject', requireRole('creator'), rejectContribution);

module.exports = router;
