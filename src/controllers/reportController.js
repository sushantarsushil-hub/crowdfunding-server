const ReportService = require('../services/reportService');
const catchAsync = require('../utils/catchAsync');
const { sendSuccess } = require('../utils/responseHandler');

/**
 * Controller for Supporter Campaign Reports and Admin Moderation Endpoints
 */

// POST /api/v1/reports - Supporter submits a campaign report
const createReport = catchAsync(async (req, res) => {
  const { campaign_id, campaignId, reason } = req.body;

  const report = await ReportService.createReport({
    campaign_id,
    campaignId,
    reason,
    supporterUser: req.user,
  });

  return sendSuccess(res, 201, 'Campaign report submitted successfully and is pending Admin review', { report });
});

// GET /api/v1/admin/reports - Admin lists all campaign reports
const getReports = catchAsync(async (req, res) => {
  const { page = 1, limit = 10, status } = req.query;
  const result = await ReportService.getReports({ page: Number(page), limit: Number(limit), status });
  return sendSuccess(res, 200, 'Campaign reports retrieved successfully', { reports: result.reports }, result.pagination);
});

// PATCH /api/v1/admin/reports/:id/resolve - Admin resolves a report
const resolveReport = catchAsync(async (req, res) => {
  const report = await ReportService.resolveReport(req.params.id);
  return sendSuccess(res, 200, 'Report marked as resolved successfully', { report });
});

// POST & PATCH /api/v1/admin/reports/:id/suspend - Admin suspends the reported campaign and resolves report
const suspendCampaign = catchAsync(async (req, res) => {
  const result = await ReportService.suspendReportedCampaign(req.params.id, req.user);
  return sendSuccess(res, 200, 'Reported campaign suspended successfully', result);
});

// DELETE /api/v1/admin/reports/:id/campaign - Admin deletes the reported campaign and refunds supporters
const deleteCampaignFromReport = catchAsync(async (req, res) => {
  const result = await ReportService.deleteReportedCampaign(req.params.id, req.user);
  return sendSuccess(res, 200, 'Reported campaign deleted and all supporter contributions refunded', result);
});

module.exports = {
  createReport,
  getReports,
  resolveReport,
  suspendCampaign,
  deleteCampaignFromReport,
};
