const mongoose = require('mongoose');
const Campaign = require('../models/Campaign');
const Contribution = require('../models/Contribution');
const User = require('../models/User');
const NotificationService = require('./notificationService');
const AppError = require('../utils/AppError');

/**
 * Service encapsulating Contribution logic: reservation, approval, rejection, and credit lifecycle.
 */
class ContributionService {
  /**
   * Helper to format sanitized contribution response object
   */
  static sanitizeContribution(doc) {
    if (!doc) return null;
    return doc.toObject ? doc.toObject({ virtuals: true }) : doc;
  }

  /**
   * Supporter creates a new contribution for an approved, active campaign.
   * Deducts credits immediately and sets contribution status to 'pending'.
   */
  static async createContribution({ campaignId, contributionAmount, message = '', supporterUser }) {
    const amount = Number(contributionAmount);
    if (!amount || amount <= 0) {
      throw new AppError('Contribution amount must be a positive integer.', 400);
    }

    const campaign = await Campaign.findById(campaignId);
    if (!campaign) {
      throw new AppError('Campaign not found.', 404);
    }

    // 1) Verify campaign status is approved
    if (campaign.status !== 'approved') {
      throw new AppError('Contributions are only accepted for approved campaigns.', 400);
    }

    // 2) Verify campaign deadline has not passed
    if (new Date() > new Date(campaign.deadline)) {
      throw new AppError('Campaign deadline has passed. Further contributions are not allowed.', 400);
    }

    // 3) Verify contribution meets minimum contribution requirement
    if (amount < campaign.minimumContribution) {
      throw new AppError(`Contribution amount must be at least ${campaign.minimumContribution} credits.`, 400);
    }

    // 4) Verify Supporter has sufficient available credits
    const supporter = await User.findById(supporterUser._id || supporterUser.id);
    if (!supporter || supporter.credits < amount) {
      throw new AppError('Insufficient credits balance to complete this contribution.', 400);
    }

    let contribution;

    // Helper for single contribution creation
    const executeContributionWrite = async (sessionOpts = {}) => {
      const updatedSupporter = await User.findOneAndUpdate(
        { _id: supporter._id, credits: { $gte: amount } },
        { $inc: { credits: -amount } },
        { returnDocument: 'after', ...sessionOpts }
      );

      if (!updatedSupporter) {
        throw new AppError('Insufficient credit balance or concurrent transaction conflict.', 400);
      }

      const newContrib = new Contribution({
        campaignId: campaign._id,
        campaignTitle: campaign.title,
        contributionAmount: amount,
        supporterId: supporter._id,
        supporterEmail: supporter.email,
        supporterName: supporter.name,
        creatorId: campaign.creatorId,
        creatorName: campaign.creatorName,
        creatorEmail: campaign.creatorEmail,
        message: message ? message.trim() : '',
        status: 'pending',
      });

      await newContrib.save(sessionOpts);
      return newContrib;
    };

    let session = null;
    try {
      session = await mongoose.startSession();
      await session.withTransaction(async () => {
        contribution = await executeContributionWrite({ session });
      });
    } catch (txErr) {
      contribution = await executeContributionWrite({});
    } finally {
      if (session) {
        try { session.endSession(); } catch (e) {}
      }
    }

    // Notify Creator asynchronously
    await NotificationService.notifyContributionPlaced(contribution);

    return ContributionService.sanitizeContribution(contribution);
  }

  /**
   * Creator approves a pending contribution.
   * Updates status to 'approved', increases campaign amountRaised, and increases Creator raisedCredits.
   */
  static async approveContribution(contributionId, creatorUser) {
    const contribution = await Contribution.findById(contributionId);
    if (!contribution) {
      throw new AppError('Contribution record not found.', 404);
    }

    // Ownership check: Creator must own the associated campaign
    const creatorId = creatorUser._id || creatorUser.id;
    if (contribution.creatorId.toString() !== creatorId.toString()) {
      throw new AppError('Forbidden: You do not own the campaign associated with this contribution.', 403);
    }

    // State check: Prevent double approval, double refund, or approving after rejection
    if (contribution.status !== 'pending') {
      throw new AppError(`Contribution has already been processed (Current status: ${contribution.status}).`, 400);
    }

    let updatedContribution;

    const executeApprove = async (sessionOpts = {}) => {
      const result = await Contribution.findOneAndUpdate(
        { _id: contribution._id, status: 'pending' },
        { status: 'approved' },
        { returnDocument: 'after', ...sessionOpts }
      );

      if (!result) {
        throw new AppError('Contribution was already processed by another request.', 400);
      }

      await Campaign.findByIdAndUpdate(
        contribution.campaignId,
        { $inc: { amountRaised: contribution.contributionAmount } },
        sessionOpts
      );

      await User.findByIdAndUpdate(
        contribution.creatorId,
        { $inc: { raisedCredits: contribution.contributionAmount } },
        sessionOpts
      );

      return result;
    };

    let session = null;
    try {
      session = await mongoose.startSession();
      await session.withTransaction(async () => {
        updatedContribution = await executeApprove({ session });
      });
    } catch (txErr) {
      updatedContribution = await executeApprove({});
    } finally {
      if (session) {
        try { session.endSession(); } catch (e) {}
      }
    }

    await NotificationService.notifyContributionApproved(updatedContribution);
    return ContributionService.sanitizeContribution(updatedContribution);
  }

  /**
   * Creator rejects a pending contribution.
   * Refunds contribution amount to Supporter credits balance.
   */
  static async rejectContribution(contributionId, rejectionReason = '', creatorUser = null) {

    const contribution = await Contribution.findById(contributionId);
    if (!contribution) {
      throw new AppError('Contribution record not found.', 404);
    }

    const creatorId = creatorUser ? (creatorUser._id || creatorUser.id) : null;
    if (creatorId && contribution.creatorId.toString() !== creatorId.toString()) {
      throw new AppError('Forbidden: You do not own the campaign associated with this contribution.', 403);
    }

    // State check: Prevent double rejection or rejecting after approval
    if (contribution.status !== 'pending') {
      throw new AppError(`Contribution has already been processed (Current status: ${contribution.status}).`, 400);
    }

    let updatedContribution;

    const executeReject = async (sessionOpts = {}) => {
      const result = await Contribution.findOneAndUpdate(
        { _id: contribution._id, status: 'pending' },
        { status: 'rejected', rejectionReason: rejectionReason || 'Rejected by Creator' },
        { returnDocument: 'after', ...sessionOpts }
      );

      if (!result) {
        throw new AppError('Contribution was already processed by another request.', 400);
      }

      await User.findByIdAndUpdate(
        contribution.supporterId,
        { $inc: { credits: contribution.contributionAmount } },
        sessionOpts
      );

      return result;
    };

    let session = null;
    try {
      session = await mongoose.startSession();
      await session.withTransaction(async () => {
        updatedContribution = await executeReject({ session });
      });
    } catch (txErr) {
      updatedContribution = await executeReject({});
    } finally {
      if (session) {
        try { session.endSession(); } catch (e) {}
      }
    }

    await NotificationService.notifyContributionRejected(updatedContribution, rejectionReason);
    return ContributionService.sanitizeContribution(updatedContribution);
  }

  /**
   * Get pending contributions for Creator's campaigns
   */
  static async getPendingContributionsForCreator(creatorUserId, { page = 1, limit = 10 }) {
    const skip = (page - 1) * limit;
    const filter = { creatorId: creatorUserId, status: 'pending' };

    const [contributions, total] = await Promise.all([
      Contribution.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Contribution.countDocuments(filter),
    ]);

    return {
      contributions: contributions.map((c) => ContributionService.sanitizeContribution(c)),
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get contribution history for authenticated Supporter
   */
  static async getSupporterContributions(supporterUserId, { page = 1, limit = 10, status }) {
    const skip = (page - 1) * limit;
    const filter = { supporterId: supporterUserId };
    if (status && ['pending', 'approved', 'rejected'].includes(status)) {
      filter.status = status;
    }

    const [contributions, total] = await Promise.all([
      Contribution.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Contribution.countDocuments(filter),
    ]);

    return {
      contributions: contributions.map((c) => ContributionService.sanitizeContribution(c)),
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}

module.exports = ContributionService;
