const Contribution = require('../models/Contribution');
const ContributionService = require('../services/contributionService');
const catchAsync = require('../utils/catchAsync');
const { sendSuccess } = require('../utils/responseHandler');

/**
 * GET /api/creator/contributions/pending
 * List all pending contributions across campaigns owned by logged-in Creator.
 */
const getPendingContributions = catchAsync(async (req, res, next) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;

  const filter = {
    creatorId: req.user._id,
    status: 'pending',
  };

  const [contributions, total] = await Promise.all([
    Contribution.find(filter).sort({ createdAt: 1 }).skip(skip).limit(limit),
    Contribution.countDocuments(filter),
  ]);

  return sendSuccess(res, 200, 'Pending contributions retrieved successfully', { contributions }, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
});

/**
 * PATCH /api/creator/contributions/:id/approve
 * Approve pending contribution (Increases campaign amountRaised & Creator raisedCredits).
 */
const approveContribution = catchAsync(async (req, res, next) => {
  const contribution = await ContributionService.approveContribution(req.params.id, req.user);
  return sendSuccess(res, 200, 'Contribution approved successfully', { contribution });
});

/**
 * PATCH /api/creator/contributions/:id/reject
 * Reject pending contribution (Refunds credits back to Supporter).
 */
const rejectContribution = catchAsync(async (req, res, next) => {
  const { rejectionReason = '' } = req.body;
  const contribution = await ContributionService.rejectContribution(req.params.id, rejectionReason, req.user);
  return sendSuccess(res, 200, 'Contribution rejected successfully and credits refunded', { contribution });
});

module.exports = {
  getPendingContributions,
  approveContribution,
  rejectContribution,
};
