const campaignService = require('../services/campaignService');
const catchAsync = require('../utils/catchAsync');
const { sendSuccess } = require('../utils/responseHandler');

/**
 * Controller for Admin Campaign Moderation Endpoints
 */

// GET /api/v1/admin/campaigns - List all campaigns
const getAllCampaigns = catchAsync(async (req, res) => {
  const { page = 1, limit = 10, status, category, search } = req.query;
  const result = await campaignService.getAllCampaignsForAdmin({ page: Number(page), limit: Number(limit), status, category, search });
  return sendSuccess(res, 200, 'All campaigns retrieved successfully', { campaigns: result.campaigns }, result.pagination);
});

// GET /api/v1/admin/campaigns/pending - List pending campaigns for review
const getPendingCampaigns = catchAsync(async (req, res) => {
  const { page = 1, limit = 10 } = req.query;
  const result = await campaignService.getAllCampaignsForAdmin({ page: Number(page), limit: Number(limit), status: 'pending' });
  return sendSuccess(res, 200, 'Pending campaigns retrieved successfully', { campaigns: result.campaigns }, result.pagination);
});

// PATCH /api/v1/admin/campaigns/:id/approve - Approve pending campaign
const approveCampaign = catchAsync(async (req, res) => {
  const campaign = await campaignService.updateCampaignStatusByAdmin(req.params.id, 'approved');
  return sendSuccess(res, 200, 'Campaign approved successfully', { campaign });
});

// PATCH /api/v1/admin/campaigns/:id/reject - Reject pending campaign
const rejectCampaign = catchAsync(async (req, res) => {
  const { rejectionReason } = req.body;
  const campaign = await campaignService.updateCampaignStatusByAdmin(req.params.id, 'rejected', rejectionReason);
  return sendSuccess(res, 200, 'Campaign rejected successfully', { campaign });
});

// PATCH /api/v1/admin/campaigns/:id/suspend - Suspend campaign
const suspendCampaign = catchAsync(async (req, res) => {
  const campaign = await campaignService.updateCampaignStatusByAdmin(req.params.id, 'suspended');
  return sendSuccess(res, 200, 'Campaign suspended successfully', { campaign });
});

// DELETE /api/v1/admin/campaigns/:id - Delete campaign and trigger cascade refunds to supporters
const deleteCampaignByAdmin = catchAsync(async (req, res) => {
  const result = await campaignService.deleteCampaignAndRefund(req.params.id, req.user);
  return sendSuccess(res, 200, 'Campaign deleted by Admin and all contributions refunded', result);
});

module.exports = {
  getAllCampaigns,
  getPendingCampaigns,
  approveCampaign,
  rejectCampaign,
  suspendCampaign,
  deleteCampaignByAdmin,
};
