const mongoose = require('mongoose');
const Withdrawal = require('../models/Withdrawal');
const User = require('../models/User');
const NotificationService = require('./notificationService');
const AppError = require('../utils/AppError');

/**
 * Service encapsulating Creator Withdrawal requests and Admin payout moderation.
 */
class WithdrawalService {
  /**
   * Helper to format sanitized withdrawal response object
   */
  static sanitizeWithdrawal(doc) {
    if (!doc) return null;
    return doc.toObject ? doc.toObject({ virtuals: true }) : doc;
  }

  /**
   * Creator submits a credit withdrawal request.
   * Calculates USD payout strictly on server-side (20 credits = $1 USD).
   * Atomically reserves requested raised credits to prevent overspending / double requests.
   */
  static async requestWithdrawal({ withdrawal_credit, withdrawalCredits, payment_system, paymentSystem, account_number, accountNumber, creatorUser }) {
    const creditsToWithdraw = Number(withdrawalCredits || withdrawal_credit);
    const system = (paymentSystem || payment_system || 'bank_transfer').trim();
    const account = (accountNumber || account_number || '').trim();

    if (creatorUser.role !== 'creator') {
      throw new AppError('Only authenticated Creators can submit withdrawal requests.', 403);
    }

    if (!creditsToWithdraw || creditsToWithdraw <= 0 || !Number.isInteger(creditsToWithdraw)) {
      throw new AppError('Withdrawal credit quantity must be a positive integer.', 400);
    }

    if (creditsToWithdraw < 200) {
      throw new AppError('Minimum withdrawal threshold is 200 raised credits ($10 USD).', 400);
    }

    if (!account) {
      throw new AppError('Payout account number or payment system handle is required.', 400);
    }

    // Check Creator's available raisedCredits balance
    const creator = await User.findById(creatorUser._id || creatorUser.id);
    if (!creator || creator.raisedCredits < creditsToWithdraw) {
      throw new AppError(`Insufficient raised credits balance. Available: ${creator ? creator.raisedCredits : 0} raised credits.`, 400);
    }

    // Calculate dollar amount on server-side strictly (20 credits = $1 USD)
    const calculatedAmountUSD = creditsToWithdraw / 20;

    let withdrawal;

    const executeWithdrawalWrite = async (sessionOpts = {}) => {
      // Atomically reserve/deduct raised credits from Creator
      const updatedCreator = await User.findOneAndUpdate(
        { _id: creator._id, raisedCredits: { $gte: creditsToWithdraw } },
        { $inc: { raisedCredits: -creditsToWithdraw } },
        { returnDocument: 'after', ...sessionOpts }
      );

      if (!updatedCreator) {
        throw new AppError('Insufficient raised credits balance or concurrent request conflict.', 400);
      }

      const newWithdrawal = new Withdrawal({
        creatorId: creator._id,
        creatorEmail: creator.email,
        creatorName: creator.name,
        withdrawalCredits: creditsToWithdraw,
        withdrawalAmount: calculatedAmountUSD,
        paymentSystem: system,
        accountNumber: account,
        status: 'pending',
      });

      await newWithdrawal.save(sessionOpts);
      return newWithdrawal;
    };

    let session = null;
    try {
      session = await mongoose.startSession();
      await session.withTransaction(async () => {
        withdrawal = await executeWithdrawalWrite({ session });
      });
    } catch (txErr) {
      withdrawal = await executeWithdrawalWrite({});
    } finally {
      if (session) {
        try { session.endSession(); } catch (e) {}
      }
    }

    // Send confirmation notification
    await NotificationService.notifyWithdrawalRequested(withdrawal);

    return WithdrawalService.sanitizeWithdrawal(withdrawal);
  }

  /**
   * Admin approves a pending withdrawal request.
   */
  static async approveWithdrawal(withdrawalId, adminUser) {
    const withdrawal = await Withdrawal.findById(withdrawalId);
    if (!withdrawal) {
      throw new AppError('Withdrawal request not found.', 404);
    }

    // State check: Prevent double approval or approving after rejection
    if (withdrawal.status !== 'pending') {
      throw new AppError(`Withdrawal request has already been processed (Current status: ${withdrawal.status}).`, 400);
    }

    let updatedWithdrawal;

    const executeApprove = async (sessionOpts = {}) => {
      const result = await Withdrawal.findOneAndUpdate(
        { _id: withdrawal._id, status: 'pending' },
        {
          status: 'approved',
          adminId: adminUser._id || adminUser.id,
          processedAt: new Date(),
        },
        { returnDocument: 'after', ...sessionOpts }
      );

      if (!result) {
        throw new AppError('Withdrawal request was already processed by another Admin session.', 400);
      }
      return result;
    };

    let session = null;
    try {
      session = await mongoose.startSession();
      await session.withTransaction(async () => {
        updatedWithdrawal = await executeApprove({ session });
      });
    } catch (txErr) {
      updatedWithdrawal = await executeApprove({});
    } finally {
      if (session) {
        try { session.endSession(); } catch (e) {}
      }
    }

    // Notify Creator of approval
    await NotificationService.notifyWithdrawalApproved(updatedWithdrawal);

    return WithdrawalService.sanitizeWithdrawal(updatedWithdrawal);
  }

  /**
   * Admin rejects a pending withdrawal request.
   * Releases reserved raised credits back to Creator's balance.
   */
  static async rejectWithdrawal(withdrawalId, rejectionReason = '', adminUser) {
    const withdrawal = await Withdrawal.findById(withdrawalId);
    if (!withdrawal) {
      throw new AppError('Withdrawal request not found.', 404);
    }

    // State check: Prevent double rejection or rejecting after approval
    if (withdrawal.status !== 'pending') {
      throw new AppError(`Withdrawal request has already been processed (Current status: ${withdrawal.status}).`, 400);
    }

    let updatedWithdrawal;

    const executeReject = async (sessionOpts = {}) => {
      const result = await Withdrawal.findOneAndUpdate(
        { _id: withdrawal._id, status: 'pending' },
        {
          status: 'rejected',
          rejectionReason: rejectionReason || 'Rejected by Admin',
          adminId: adminUser._id || adminUser.id,
          processedAt: new Date(),
        },
        { returnDocument: 'after', ...sessionOpts }
      );

      if (!result) {
        throw new AppError('Withdrawal request was already processed by another Admin session.', 400);
      }

      // Release reserved raised credits back to Creator
      await User.findByIdAndUpdate(
        withdrawal.creatorId,
        { $inc: { raisedCredits: withdrawal.withdrawalCredits } },
        sessionOpts
      );

      return result;
    };

    let session = null;
    try {
      session = await mongoose.startSession();
      await session.withTransaction(async () => {
        updatedWithdrawal = await executeReject({ session });
      });
    } catch (txErr) {
      updatedWithdrawal = await executeReject({});
    } finally {
      if (session) {
        try { session.endSession(); } catch (e) {}
      }
    }

    // Notify Creator of rejection
    await NotificationService.notifyWithdrawalRejected(updatedWithdrawal, rejectionReason);

    return WithdrawalService.sanitizeWithdrawal(updatedWithdrawal);
  }

  /**
   * Admin: List pending withdrawal requests
   */
  static async getPendingWithdrawals({ page = 1, limit = 10 }) {
    const skip = (page - 1) * limit;
    const filter = { status: 'pending' };

    const [withdrawals, total] = await Promise.all([
      Withdrawal.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Withdrawal.countDocuments(filter),
    ]);

    return {
      withdrawals: withdrawals.map((w) => WithdrawalService.sanitizeWithdrawal(w)),
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Creator: List own withdrawal history
   */
  static async getCreatorWithdrawals(creatorUserId, { page = 1, limit = 10, status }) {
    const skip = (page - 1) * limit;
    const filter = { creatorId: creatorUserId };
    if (status && ['pending', 'approved', 'rejected'].includes(status)) {
      filter.status = status;
    }

    const [withdrawals, total] = await Promise.all([
      Withdrawal.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Withdrawal.countDocuments(filter),
    ]);

    return {
      withdrawals: withdrawals.map((w) => WithdrawalService.sanitizeWithdrawal(w)),
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}

module.exports = WithdrawalService;
