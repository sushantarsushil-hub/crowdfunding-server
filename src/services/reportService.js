const Report = require('../models/Report');
const Campaign = require('../models/Campaign');
const CampaignService = require('./campaignService');
const NotificationService = require('./notificationService');
const AppError = require('../utils/AppError');

/**
 * Service encapsulating Campaign Report submissions and Admin report moderation.
 */
class ReportService {
  /**
   * Helper to format sanitized report response object with virtual aliases
   */
  static sanitizeReport(doc) {
    if (!doc) return null;
    return doc.toObject ? doc.toObject({ virtuals: true }) : doc;
  }

  /**
   * Submit a new campaign report (Supporter only).
   * Validates campaign existence and prevents duplicate/spam reports.
   */
  static async createReport({ campaign_id, campaignId, reason, supporterUser }) {
    const targetCampaignId = campaignId || campaign_id;
    if (!targetCampaignId) {
      throw new AppError('Campaign ID reference is required.', 400);
    }

    if (!reason || reason.trim().length < 10) {
      throw new AppError('Report reason must be at least 10 characters long.', 400);
    }

    // 1) Validate target campaign exists
    const campaign = await Campaign.findById(targetCampaignId);
    if (!campaign) {
      throw new AppError('Target campaign not found. Cannot report a nonexistent campaign.', 404);
    }

    // 2) Validate campaign status is live/approved
    if (campaign.status !== 'approved') {
      throw new AppError('Only active approved live campaigns can be reported.', 400);
    }

    // 3) Anti-spam check: Prevent duplicate active reports from the same Supporter for the same campaign
    const existingReport = await Report.findOne({
      campaignId: campaign._id,
      reporterId: supporterUser._id || supporterUser.id,
      status: { $in: ['pending', 'reviewed'] },
    });

    if (existingReport) {
      throw new AppError('You have already submitted an active report for this campaign. Your report is under Admin review.', 409);
    }

    // 4) Create report with backend-derived reporter identity and campaign title
    const report = new Report({
      campaignId: campaign._id,
      campaignTitle: campaign.title,
      reporterId: supporterUser._id || supporterUser.id,
      reporterName: supporterUser.name,
      reporterEmail: supporterUser.email.toLowerCase().trim(),
      reason: reason.trim(),
      status: 'pending',
    });

    await report.save();
    return ReportService.sanitizeReport(report);
  }

  /**
   * Admin: List reports with pagination and status filter
   */
  static async getReports({ page = 1, limit = 10, status }) {
    const skip = (page - 1) * limit;
    const filter = {};
    if (status && ['pending', 'reviewed', 'dismissed', 'resolved'].includes(status)) {
      filter.status = status;
    }

    const [reports, total] = await Promise.all([
      Report.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Report.countDocuments(filter),
    ]);

    return {
      reports: reports.map((r) => ReportService.sanitizeReport(r)),
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Admin resolves a report.
   */
  static async resolveReport(reportId) {
    const report = await Report.findById(reportId);
    if (!report) {
      throw new AppError('Report record not found.', 404);
    }

    report.status = 'resolved';
    await report.save();
    return ReportService.sanitizeReport(report);
  }

  /**
   * Admin suspends the reported campaign and resolves the report.
   */
  static async suspendReportedCampaign(reportId, adminUser) {
    const report = await Report.findById(reportId);
    if (!report) {
      throw new AppError('Report record not found.', 404);
    }

    const campaign = await Campaign.findById(report.campaignId);
    if (campaign) {
      campaign.status = 'suspended';
      campaign.rejectionReason = 'Suspended by Admin due to verified campaign report';
      await campaign.save();

      // Notify Creator of suspension
      await NotificationService.notifyCampaignRejected(campaign, 'Suspended by Admin due to verified campaign report');
    }

    report.status = 'resolved';
    await report.save();

    return {
      report: ReportService.sanitizeReport(report),
      campaign: campaign ? campaign.toObject({ virtuals: true }) : null,
    };
  }

  /**
   * Admin deletes the reported campaign and refunds all active supporters.
   */
  static async deleteReportedCampaign(reportId, adminUser) {
    const report = await Report.findById(reportId);
    if (!report) {
      throw new AppError('Report record not found.', 404);
    }

    let refundResult = null;
    try {
      refundResult = await CampaignService.deleteCampaignAndRefund(report.campaignId, adminUser);
    } catch (err) {
      if (err.statusCode !== 404) throw err;
    }

    report.status = 'resolved';
    await report.save();

    return {
      report: ReportService.sanitizeReport(report),
      refundResult,
    };
  }
}

module.exports = ReportService;
