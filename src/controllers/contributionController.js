const contributionService = require('../services/contributionService');
const catchAsync = require('../utils/catchAsync');
const { sendSuccess } = require('../utils/responseHandler');

/**
 * Controller for Supporter and Creator Contribution Endpoints
 */

// POST /api/v1/contributions - Supporter creates a pending contribution
const createContribution = catchAsync(async (req, res) => {
  const { campaignId, campaign_id, contributionAmount, contribution_amount, credits, message } = req.body;
  const contribution = await contributionService.createContribution({
    campaignId: campaignId || campaign_id,
    contributionAmount: contributionAmount || contribution_amount || credits,
    message,
    supporterUser: req.user,
  });

  return sendSuccess(res, 201, 'Contribution submitted successfully and is pending Creator approval', { contribution });
});

// GET /api/v1/contributions/my-contributions - Supporter views contribution history
const getMyContributions = catchAsync(async (req, res) => {
  const { page = 1, limit = 10, status } = req.query;
  const result = await contributionService.getSupporterContributions(req.user.id, { page: Number(page), limit: Number(limit), status });
  return sendSuccess(res, 200, 'Supporter contribution history retrieved successfully', { contributions: result.contributions }, result.pagination);
});

// GET /api/v1/contributions/creator/pending - Creator views pending contributions for their campaigns
const getPendingContributionsForCreator = catchAsync(async (req, res) => {
  const { page = 1, limit = 10 } = req.query;
  const result = await contributionService.getPendingContributionsForCreator(req.user.id, { page: Number(page), limit: Number(limit) });
  return sendSuccess(res, 200, 'Pending contributions for your campaigns retrieved successfully', { contributions: result.contributions }, result.pagination);
});

// PATCH /api/v1/contributions/:id/approve - Creator approves a pending contribution
const approveContribution = catchAsync(async (req, res) => {
  const contribution = await contributionService.approveContribution(req.params.id, req.user);
  return sendSuccess(res, 200, 'Contribution approved successfully', { contribution });
});

// PATCH /api/v1/contributions/:id/reject - Creator rejects a pending contribution and refunds supporter credits
const rejectContribution = catchAsync(async (req, res) => {
  const { rejectionReason } = req.body;
  const contribution = await contributionService.rejectContribution(req.params.id, rejectionReason, req.user);
  return sendSuccess(res, 200, 'Contribution rejected and supporter credits refunded successfully', { contribution });
});

module.exports = {
  createContribution,
  getMyContributions,
  getPendingContributionsForCreator,
  approveContribution,
  rejectContribution,
};
