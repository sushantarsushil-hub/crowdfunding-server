const User = require('../models/User');
const Campaign = require('../models/Campaign');
const Contribution = require('../models/Contribution');
const Withdrawal = require('../models/Withdrawal');
const Notification = require('../models/Notification');
const Report = require('../models/Report');
const AppError = require('../utils/AppError');

/**
 * Service encapsulating User management, profile updates, and cascade deletion.
 */
class UserService {
  /**
   * Format sanitized user response with snake_case and camelCase compatibility
   */
  sanitizeUser(user) {
    const userObj = user.toObject ? user.toObject({ virtuals: true }) : { ...user };
    delete userObj.passwordHash;
    delete userObj.__v;
    return {
      id: userObj._id || userObj.id,
      name: userObj.name,
      email: userObj.email,
      photoUrl: userObj.photoUrl || '',
      profile_image: userObj.photoUrl || '',
      role: userObj.role,
      credits: userObj.credits || 0,
      raisedCredits: userObj.raisedCredits || 0,
      raised_credits: userObj.raisedCredits || 0,
      authenticationProvider: userObj.authenticationProvider || 'email',
      hasReceivedBonus: userObj.hasReceivedBonus || false,
      createdAt: userObj.createdAt,
      updatedAt: userObj.updatedAt,
    };
  }

  /**
   * Get user profile by ID
   */
  async getUserById(userId) {
    const user = await User.findById(userId);
    if (!user) {
      throw new AppError('User profile not found.', 404);
    }
    return this.sanitizeUser(user);
  }

  /**
   * Update user profile (name, photoUrl)
   * Enforces that normal users CANNOT update role, credits, or raised credits.
   */
  async updateUserProfile(userId, updateData) {
    const allowedUpdates = {};
    if (updateData.name) allowedUpdates.name = updateData.name.trim();
    if (updateData.photoUrl !== undefined) allowedUpdates.photoUrl = updateData.photoUrl;
    if (updateData.profile_image !== undefined) allowedUpdates.photoUrl = updateData.profile_image;

    // Explicitly reject/ignore role, credits, and raisedCredits if sent by client
    delete allowedUpdates.role;
    delete allowedUpdates.credits;
    delete allowedUpdates.raisedCredits;
    delete allowedUpdates.raised_credits;

    const user = await User.findByIdAndUpdate(userId, allowedUpdates, {
      new: true,
      runValidators: true,
    });

    if (!user) {
      throw new AppError('User not found.', 404);
    }
    return this.sanitizeUser(user);
  }

  /**
   * Admin: List users with pagination and search
   */
  async getUsers({ page = 1, limit = 10, search, role }) {
    const skip = (page - 1) * limit;
    const filter = {};

    if (role && ['supporter', 'creator', 'admin'].includes(role)) {
      filter.role = role;
    }

    if (search) {
      const regex = new RegExp(search, 'i');
      filter.$or = [{ name: regex }, { email: regex }];
    }

    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      User.countDocuments(filter),
    ]);

    const sanitizedUsers = users.map((u) => this.sanitizeUser(u));
    return {
      users: sanitizedUsers,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Admin: Update user role
   */
  async updateUserRole(adminUserId, targetUserId, newRole) {
    if (!['supporter', 'creator', 'admin'].includes(newRole)) {
      throw new AppError('Invalid role. Role must be supporter, creator, or admin.', 400);
    }

    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
      throw new AppError('Target user not found.', 404);
    }

    const primaryAdminEmail = process.env.ADMIN_EMAIL || 'admin@crowdfunding.com';
    if (targetUser.email === primaryAdminEmail && newRole !== 'admin') {
      throw new AppError('The primary System Admin role cannot be demoted.', 403);
    }

    if (targetUser._id.toString() === adminUserId.toString() && newRole !== 'admin') {
      const adminCount = await User.countDocuments({ role: 'admin' });
      if (adminCount <= 1) {
        throw new AppError('Cannot demote your own account when you are the sole Admin.', 403);
      }
    }

    targetUser.role = newRole;
    await targetUser.save();
    return this.sanitizeUser(targetUser);
  }

  /**
   * Admin: Delete user cleanly with financial safety & cascade handling
   */
  async deleteUser(adminUserId, targetUserId) {
    const primaryAdminEmail = process.env.ADMIN_EMAIL || 'admin@crowdfunding.com';

    const user = await User.findById(targetUserId);
    if (!user) {
      throw new AppError('User not found.', 404);
    }

    if (user._id.toString() === adminUserId.toString()) {
      throw new AppError('You cannot delete your own active Admin account.', 403);
    }

    if (user.email === primaryAdminEmail) {
      throw new AppError('The primary System Admin account cannot be deleted.', 403);
    }

    if (user.role === 'admin') {
      const adminCount = await User.countDocuments({ role: 'admin' });
      if (adminCount <= 1) {
        throw new AppError('Cannot delete the sole remaining Admin user.', 403);
      }
    }

    // CASCADE FINANCIAL SAFETY LOGIC
    if (user.role === 'creator') {
      // 1) Find Creator's campaigns
      const creatorCampaigns = await Campaign.find({ creatorId: user._id });
      const campaignIds = creatorCampaigns.map((c) => c._id);

      // Refund pending or approved contributions for active campaigns to Supporters
      const pendingContributions = await Contribution.find({ campaignId: { $in: campaignIds }, status: 'pending' });
      for (const contrib of pendingContributions) {
        await User.findByIdAndUpdate(contrib.supporterId, { $inc: { credits: contrib.contributionAmount } });
        contrib.status = 'rejected';
        contrib.rejectionReason = 'Campaign deleted due to Creator account removal.';
        await contrib.save();
      }

      // Delete/archive creator campaigns and pending withdrawals
      await Campaign.deleteMany({ creatorId: user._id });
      await Withdrawal.deleteMany({ creatorId: user._id, status: 'pending' });
    } else if (user.role === 'supporter') {
      // Refund any pending contributions made by this Supporter
      const supporterPendingContribs = await Contribution.find({ supporterId: user._id, status: 'pending' });
      for (const contrib of supporterPendingContribs) {
        contrib.status = 'rejected';
        contrib.rejectionReason = 'Supporter account deleted.';
        await contrib.save();
      }
    }

    // Remove user notifications & reports
    await Notification.deleteMany({ recipientId: user._id });
    await Report.deleteMany({ reporterId: user._id });

    // Delete user document
    await User.findByIdAndDelete(user._id);
    return { userId: user._id };
  }
}

module.exports = new UserService();
