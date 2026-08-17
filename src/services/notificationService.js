const Notification = require('../models/Notification');
const AppError = require('../utils/AppError');

/**
 * NotificationService creates, persists, and manages in-app notification records.
 */
class NotificationService {
  /**
   * Helper to format sanitized notification object with required user_id and time aliases
   */
  static sanitizeNotification(doc) {
    if (!doc) return null;
    const n = doc.toObject ? doc.toObject({ virtuals: true }) : doc;
    return {
      id: n._id || n.id,
      user_id: n.recipientId,
      recipientId: n.recipientId,
      toEmail: n.toEmail,
      title: n.title || 'Notification',
      message: n.message,
      type: n.type,
      actionRoute: n.actionRoute || '',
      read: Boolean(n.read),
      time: n.createdAt,
      createdAt: n.createdAt,
      updatedAt: n.updatedAt,
    };
  }

  /**
   * Create a notification document
   */
  static async createNotification({
    recipientId,
    toEmail,
    title,
    message,
    type,
    actionRoute = '',
  }) {
    try {
      const notification = new Notification({
        recipientId,
        toEmail: (toEmail || '').toLowerCase().trim(),
        title,
        message,
        type,
        actionRoute,
      });
      await notification.save();
      return NotificationService.sanitizeNotification(notification);
    } catch (error) {
      console.error(`❌ Notification Creation Error: ${error.message}`);
      return null;
    }
  }

  /**
   * Get paginated notifications for logged-in user, sorted newest first
   */
  static async getUserNotifications(userId, { page = 1, limit = 10, unreadOnly = false }) {
    const skip = (page - 1) * limit;
    const filter = { recipientId: userId };
    if (unreadOnly) {
      filter.read = false;
    }

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Notification.countDocuments(filter),
      Notification.countDocuments({ recipientId: userId, read: false }),
    ]);

    return {
      notifications: notifications.map((n) => NotificationService.sanitizeNotification(n)),
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        unreadCount,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Mark a single notification as read
   */
  static async markAsRead(notificationId, userId) {
    const notification = await Notification.findOne({
      _id: notificationId,
      recipientId: userId,
    });

    if (!notification) {
      throw new AppError('Notification not found or access denied.', 404);
    }

    notification.read = true;
    await notification.save();
    return NotificationService.sanitizeNotification(notification);
  }

  /**
   * Mark all notifications for logged-in user as read
   */
  static async markAllAsRead(userId) {
    await Notification.updateMany(
      { recipientId: userId, read: false },
      { $set: { read: true } }
    );
    return { success: true, message: 'All notifications marked as read' };
  }

  // --- TRIGGER METHODS ---

  /** 1. Supporter creates contribution -> Creator notified */
  static async notifyContributionPlaced(contribution) {
    return this.createNotification({
      recipientId: contribution.creatorId,
      toEmail: contribution.creatorEmail,
      title: 'New Contribution Received 💰',
      message: `${contribution.supporterName} contributed ${contribution.contributionAmount} credits to "${contribution.campaignTitle}". Approval pending.`,
      type: 'CONTRIBUTION_PLACED',
      actionRoute: '/dashboard/creator/contributions',
    });
  }

  /** 2. Creator approves contribution -> Supporter notified */
  static async notifyContributionApproved(contribution) {
    return this.createNotification({
      recipientId: contribution.supporterId,
      toEmail: contribution.supporterEmail,
      title: 'Contribution Approved! 🎉',
      message: `Your contribution of ${contribution.contributionAmount} credits to "${contribution.campaignTitle}" was approved by ${contribution.creatorName}.`,
      type: 'CONTRIBUTION_APPROVED',
      actionRoute: `/campaigns/${contribution.campaignId}`,
    });
  }

  /** 3. Creator rejects contribution -> Supporter notified */
  static async notifyContributionRejected(contribution, reason = '') {
    const reasonText = reason ? ` Reason: ${reason}` : '';
    return this.createNotification({
      recipientId: contribution.supporterId,
      toEmail: contribution.supporterEmail,
      title: 'Contribution Update',
      message: `Your contribution of ${contribution.contributionAmount} credits to "${contribution.campaignTitle}" was rejected by ${contribution.creatorName}.${reasonText} Credits have been refunded to your balance.`,
      type: 'CONTRIBUTION_REJECTED',
      actionRoute: '/dashboard/supporter',
    });
  }

  /** 4. Admin approves campaign -> Creator notified */
  static async notifyCampaignApproved(campaign) {
    return this.createNotification({
      recipientId: campaign.creatorId,
      toEmail: campaign.creatorEmail,
      title: 'Campaign Approved! 🎉',
      message: `Congratulations! Your campaign "${campaign.title}" has been approved by an Admin and is now live on the platform.`,
      type: 'CAMPAIGN_APPROVED',
      actionRoute: `/campaigns/${campaign._id || campaign.id}`,
    });
  }

  /** 5. Admin rejects campaign -> Creator notified */
  static async notifyCampaignRejected(campaign, reason = '') {
    const reasonText = reason ? ` Reason: ${reason}` : '';
    return this.createNotification({
      recipientId: campaign.creatorId,
      toEmail: campaign.creatorEmail,
      title: 'Campaign Status Update',
      message: `Your campaign "${campaign.title}" was not approved.${reasonText}`,
      type: 'CAMPAIGN_REJECTED',
      actionRoute: `/campaigns/${campaign._id || campaign.id}`,
    });
  }

  /** 6. Admin approves withdrawal -> Creator notified */
  static async notifyWithdrawalApproved(withdrawal) {
    return this.createNotification({
      recipientId: withdrawal.creatorId,
      toEmail: withdrawal.creatorEmail,
      title: 'Withdrawal Approved! 🎉',
      message: `Your withdrawal request of ${withdrawal.withdrawalCredits} credits ($${withdrawal.withdrawalAmount} USD) was approved by Admin.`,
      type: 'WITHDRAWAL_APPROVED',
      actionRoute: '/dashboard/creator/withdrawals',
    });
  }

  /** 7. Admin rejects withdrawal -> Creator notified */
  static async notifyWithdrawalRejected(withdrawal, reason = '') {
    const reasonText = reason ? ` Reason: ${reason}` : '';
    return this.createNotification({
      recipientId: withdrawal.creatorId,
      toEmail: withdrawal.creatorEmail,
      title: 'Withdrawal Request Update',
      message: `Your withdrawal request of ${withdrawal.withdrawalCredits} credits was rejected.${reasonText} ${withdrawal.withdrawalCredits} credits have been returned to your raised balance.`,
      type: 'WITHDRAWAL_REJECTED',
      actionRoute: '/dashboard/creator/withdrawals',
    });
  }

  /** Helper: Notify Supporter when campaign deleted and refunded */
  static async notifyCampaignRefunded(supporterId, supporterEmail, campaignTitle, refundedCredits) {
    return this.createNotification({
      recipientId: supporterId,
      toEmail: supporterEmail,
      title: 'Contribution Refunded',
      message: `The campaign "${campaignTitle}" was deleted. Your contribution of ${refundedCredits} credits has been refunded to your account.`,
      type: 'CAMPAIGN_REFUNDED',
      actionRoute: '/dashboard/supporter',
    });
  }

  /** Helper: Notify Creator when campaign submitted */
  static async notifyCampaignSubmitted(campaign, creator) {
    return this.createNotification({
      recipientId: creator._id || creator.id,
      toEmail: creator.email,
      title: 'Campaign Submitted',
      message: `Your campaign "${campaign.title}" has been submitted and is currently pending Admin review.`,
      type: 'CAMPAIGN_SUBMITTED',
      actionRoute: `/campaigns/${campaign._id || campaign.id}`,
    });
  }

  /** Helper: Notify Creator when withdrawal requested */
  static async notifyWithdrawalRequested(withdrawal) {
    return this.createNotification({
      recipientId: withdrawal.creatorId,
      toEmail: withdrawal.creatorEmail,
      title: 'Withdrawal Request Submitted',
      message: `Your withdrawal request for ${withdrawal.withdrawalCredits} credits ($${withdrawal.withdrawalAmount} USD) has been submitted and is pending Admin approval.`,
      type: 'WITHDRAWAL_REQUESTED',
      actionRoute: '/dashboard/creator/withdrawals',
    });
  }
}

module.exports = NotificationService;
