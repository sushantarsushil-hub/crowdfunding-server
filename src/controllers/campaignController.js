const campaignService = require('../services/campaignService');
const catchAsync = require('../utils/catchAsync');
const { sendSuccess } = require('../utils/responseHandler');

/**
 * Controller for Public and Creator Campaign Endpoints
 */

// GET /api/v1/campaigns - Public discoverable approved campaigns feed with search, filtering, and sorting
const getPublicCampaigns = catchAsync(async (req, res) => {
  const { category, search, minGoal, maxGoal, deadline, sort, page = 1, limit = 10 } = req.query;

  const result = await campaignService.getPublicCampaigns({
    category,
    search,
    minGoal,
    maxGoal,
    deadline,
    sort,
    page,
    limit,
  });

  return res.status(200).json({
    success: true,
    data: result.data,
    pagination: result.pagination,
  });
});

// GET /api/v1/campaigns/:id - Get detailed campaign by ID
const getCampaignById = catchAsync(async (req, res) => {
  const campaign = await campaignService.getCampaignById(req.params.id);
  return sendSuccess(res, 200, 'Campaign details retrieved successfully', { campaign });
});

// POST /api/v1/campaigns - Creator creates new campaign
const createCampaign = catchAsync(async (req, res) => {
  const campaign = await campaignService.createCampaign(req.user, req.body);
  return sendSuccess(res, 201, 'Campaign submitted successfully and is pending review', { campaign });
});

// PATCH /api/v1/campaigns/:id - Creator updates own campaign
const updateCampaign = catchAsync(async (req, res) => {
  const campaign = await campaignService.updateCampaignByCreator(req.params.id, req.user, req.body);
  return sendSuccess(res, 200, 'Campaign updated successfully', { campaign });
});

// DELETE /api/v1/campaigns/:id - Creator deletes own campaign with automated refunds
const deleteCampaign = catchAsync(async (req, res) => {
  const result = await campaignService.deleteCampaignAndRefund(req.params.id, req.user);
  return sendSuccess(res, 200, 'Campaign deleted successfully and all contributions refunded', result);
});

// GET /api/v1/campaigns/my-campaigns - List campaigns created by logged-in Creator
const getMyCampaigns = catchAsync(async (req, res) => {
  const { page = 1, limit = 10, status } = req.query;
  const result = await campaignService.getCreatorCampaigns(req.user.id, { page: Number(page), limit: Number(limit), status });
  return sendSuccess(res, 200, 'Creator campaigns retrieved successfully', { campaigns: result.campaigns }, result.pagination);
});

module.exports = {
  getPublicCampaigns,
  getCampaignById,
  createCampaign,
  updateCampaign,
  deleteCampaign,
  getMyCampaigns,
};
