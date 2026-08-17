const mongoose = require('mongoose');
const Campaign = require('../models/Campaign');
const Contribution = require('../models/Contribution');
const User = require('../models/User');
const NotificationService = require('./notificationService');
const AppError = require('../utils/AppError');

/**
 * Service encapsulating Campaign CRUD, discovery, moderation, and cascade refunds.
 */
class CampaignService {
  /**
   * Helper to format sanitized campaign response object
   */
  sanitizeCampaign(doc) {
    if (!doc) return null;
    return doc.toObject ? doc.toObject({ virtuals: true }) : doc;
  }

  /**
   * Public discovery feed with scalable server-side filtering, sorting, and pagination.
   * Returns ONLY approved active campaigns whose deadline has NOT passed.
   */
  async getPublicCampaigns({ category, search, minGoal, maxGoal, deadline, sort, page = 1, limit = 10 }) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
    const skip = (pageNum - 1) * limitNum;

    // Public feeds ONLY return approved campaigns whose deadline has NOT passed!
    const filter = {
      status: 'approved',
      deadline: { $gt: new Date() },
    };

    if (category && category.trim() !== '') {
      filter.category = category.trim();
    }

    if (search && search.trim() !== '') {
      const searchRegex = new RegExp(search.trim(), 'i');
      filter.$or = [{ title: searchRegex }, { story: searchRegex }, { category: searchRegex }];
    }

    if (minGoal !== undefined && minGoal !== '' && !isNaN(Number(minGoal))) {
      filter.fundingGoal = { ...filter.fundingGoal, $gte: Number(minGoal) };
    }

    if (maxGoal !== undefined && maxGoal !== '' && !isNaN(Number(maxGoal))) {
      filter.fundingGoal = { ...filter.fundingGoal, $lte: Number(maxGoal) };
    }

    if (deadline && deadline.trim() !== '') {
      const parsedDeadline = new Date(deadline);
      if (!isNaN(parsedDeadline.getTime())) {
        filter.deadline = { ...filter.deadline, $lte: parsedDeadline };
      }
    }

    // Determine sorting order
    let sortOption = { createdAt: -1 }; // Default: newest
    if (sort) {
      const s = sort.toLowerCase().trim();
      if (s === 'newest' || s === '-createdat' || s === 'createdat_desc') {
        sortOption = { createdAt: -1 };
      } else if (s === 'oldest' || s === 'createdat' || s === 'createdat_asc') {
        sortOption = { createdAt: 1 };
      } else if (s === 'highest funded' || s === 'highest_funded' || s === '-amountraised' || s === 'raised-desc') {
        sortOption = { amountRaised: -1 };
      } else if (s === 'lowest funded' || s === 'lowest_funded' || s === 'amountraised' || s === 'raised-asc') {
        sortOption = { amountRaised: 1 };
      } else if (s === 'ending-soon' || s === 'deadline' || s === 'deadline-asc') {
        sortOption = { deadline: 1 };
      } else if (s === 'highest goal' || s === 'highest_goal' || s === '-fundinggoal' || s === 'goal-desc') {
        sortOption = { fundingGoal: -1 };
      } else if (s === 'lowest goal' || s === 'lowest_goal' || s === 'fundinggoal' || s === 'goal-asc') {
        sortOption = { fundingGoal: 1 };
      }
    }

    // Optimized mongo query utilizing indexes and limit/skip
    const [campaigns, total] = await Promise.all([
      Campaign.find(filter).sort(sortOption).skip(skip).limit(limitNum),
      Campaign.countDocuments(filter),
    ]);

    const sanitized = campaigns.map((c) => this.sanitizeCampaign(c));
    const totalPages = Math.ceil(total / limitNum) || 1;

    return {
      success: true,
      data: sanitized,
      campaigns: sanitized, // for backward compatibility
      pagination: {
        currentPage: pageNum,
        page: pageNum,
        totalPages,
        totalItems: total,
        total,
        limit: limitNum,
      },
    };
  }

  /**
   * Get single campaign details by ID
   */
  async getCampaignById(campaignId) {
    const campaign = await Campaign.findById(campaignId);
    if (!campaign) {
      throw new AppError('Campaign not found', 404);
    }
    return this.sanitizeCampaign(campaign);
  }

  /**
   * Creator creates a new campaign.
   * Creator identity comes strictly from reqUser. Client creator_email and creator_id are ignored.
   */
  async createCampaign(creatorUser, data) {
    const title = data.title || data.campaign_title;
    const story = data.story || data.campaign_story;
    const category = data.category;
    const fundingGoal = data.fundingGoal || data.funding_goal;
    const minimumContribution = data.minimumContribution || data.minimum_contribution || 1;
    const deadline = data.deadline;
    const rewardInfo = data.rewardInfo || data.reward_info || '';
    const imageUrl = data.imageUrl || data.image_url || data.campaign_image_url;

    if (!title || !story || !category || !fundingGoal || !deadline || !imageUrl) {
      throw new AppError('Missing required campaign fields: title, story, category, fundingGoal, deadline, and imageUrl.', 400);
    }

    if (new Date(deadline) <= new Date()) {
      throw new AppError('Campaign deadline must be a future date.', 400);
    }

    const campaign = await Campaign.create({
      title: title.trim(),
      story: story.trim(),
      category: category.trim(),
      fundingGoal: Number(fundingGoal),
      minimumContribution: Number(minimumContribution),
      deadline: new Date(deadline),
      rewardInfo: rewardInfo.trim(),
      imageUrl: imageUrl.trim(),
      creatorId: creatorUser._id || creatorUser.id,
      creatorName: creatorUser.name,
      creatorEmail: creatorUser.email.toLowerCase().trim(),
      amountRaised: 0,
      status: 'pending',
    });

    // Notify Creator of pending campaign submission
    await NotificationService.notifyCampaignSubmitted(campaign, creatorUser);

    return this.sanitizeCampaign(campaign);
  }

  /**
   * Creator updates existing campaign.
   * Creator can update ONLY: title, story, reward_info.
   * Enforces ownership check.
   */
  async updateCampaignByCreator(campaignId, creatorUser, updateData) {
    const campaign = await Campaign.findById(campaignId);
    if (!campaign) {
      throw new AppError('Campaign not found', 404);
    }

    // Ownership check
    if (campaign.creatorId.toString() !== (creatorUser._id || creatorUser.id).toString()) {
      throw new AppError('Forbidden: You can only manage campaigns you created.', 403);
    }

    const allowedUpdates = {};
    if (updateData.title || updateData.campaign_title) {
      allowedUpdates.title = (updateData.title || updateData.campaign_title).trim();
    }
    if (updateData.story || updateData.campaign_story) {
      allowedUpdates.story = (updateData.story || updateData.campaign_story).trim();
    }
    if (updateData.rewardInfo !== undefined || updateData.reward_info !== undefined) {
      allowedUpdates.rewardInfo = (updateData.rewardInfo !== undefined ? updateData.rewardInfo : updateData.reward_info).trim();
    }
    if (updateData.imageUrl || updateData.image_url || updateData.campaign_image_url) {
      allowedUpdates.imageUrl = (updateData.imageUrl || updateData.image_url || updateData.campaign_image_url).trim();
    }

    const updated = await Campaign.findByIdAndUpdate(campaignId, allowedUpdates, {
      new: true,
      runValidators: true,
    });

    return this.sanitizeCampaign(updated);
  }

  /**
   * Get campaigns owned by logged-in Creator
   */
  async getCreatorCampaigns(creatorUserId, { page = 1, limit = 10, status }) {
    const skip = (page - 1) * limit;
    const filter = { creatorId: creatorUserId };
    if (status && ['pending', 'approved', 'rejected', 'suspended'].includes(status)) {
      filter.status = status;
    }

    const [campaigns, total] = await Promise.all([
      Campaign.find(filter).sort({ deadline: -1, createdAt: -1 }).skip(skip).limit(limit),
      Campaign.countDocuments(filter),
    ]);

    return {
      campaigns: campaigns.map((c) => this.sanitizeCampaign(c)),
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Admin: List all campaigns across any status
   */
  async getAllCampaignsForAdmin({ page = 1, limit = 10, status, category, search }) {
    const skip = (page - 1) * limit;
    const filter = {};

    if (status && ['pending', 'approved', 'rejected', 'suspended'].includes(status)) {
      filter.status = status;
    }
    if (category) {
      filter.category = category.trim();
    }
    if (search) {
      const searchRegex = new RegExp(search.trim(), 'i');
      filter.$or = [{ title: searchRegex }, { story: searchRegex }];
    }

    const [campaigns, total] = await Promise.all([
      Campaign.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Campaign.countDocuments(filter),
    ]);

    return {
      campaigns: campaigns.map((c) => this.sanitizeCampaign(c)),
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Admin: Moderate campaign status (approved, rejected, suspended)
   */
  async updateCampaignStatusByAdmin(campaignId, newStatus, rejectionReason = '') {
    if (!['approved', 'rejected', 'suspended'].includes(newStatus)) {
      throw new AppError('Invalid campaign status. Status must be approved, rejected, or suspended.', 400);
    }

    const campaign = await Campaign.findById(campaignId);
    if (!campaign) {
      throw new AppError('Campaign not found', 404);
    }

    campaign.status = newStatus;
    if (newStatus === 'rejected') {
      campaign.rejectionReason = rejectionReason || 'Does not meet platform guidelines';
    }
    await campaign.save();

    // Emit system notifications based on moderation action
    if (newStatus === 'approved') {
      await NotificationService.notifyCampaignApproved(campaign);
    } else if (newStatus === 'rejected') {
      await NotificationService.notifyCampaignRejected(campaign, campaign.rejectionReason);
    }

    return this.sanitizeCampaign(campaign);
  }

  /**
   * Delete campaign and refund all active/pending contributions to supporters.
   */
  async deleteCampaignAndRefund(campaignId, reqUser) {
    const campaign = await Campaign.findById(campaignId);
    if (!campaign) {
      throw new AppError('Campaign not found', 404);
    }

    const isOwner = campaign.creatorId.toString() === (reqUser._id || reqUser.id).toString();
    const isAdmin = reqUser.role === 'admin';
    if (!isOwner && !isAdmin) {
      throw new AppError('Forbidden: You do not have permission to delete this campaign.', 403);
    }

    const contributions = await Contribution.find({
      campaignId: campaign._id,
      status: { $in: ['approved', 'pending'] },
    });

    for (const contrib of contributions) {
      await User.findByIdAndUpdate(contrib.supporterId, {
        $inc: { credits: contrib.contributionAmount },
      });

      if (contrib.status === 'approved') {
        const creator = await User.findById(campaign.creatorId);
        if (creator) {
          creator.raisedCredits = Math.max(0, creator.raisedCredits - contrib.contributionAmount);
          await creator.save();
        }
      }

      contrib.status = 'rejected';
      contrib.rejectionReason = 'Campaign deleted - Contribution credits refunded';
      await contrib.save();

      await NotificationService.notifyCampaignRefunded(
        contrib.supporterId,
        contrib.supporterEmail,
        campaign.title,
        contrib.contributionAmount
      );
    }

    await Campaign.findByIdAndDelete(campaign._id);

    return { campaignId: campaign._id, refunded: true, totalRefundedContributions: contributions.length };
  }
}

module.exports = new CampaignService();
