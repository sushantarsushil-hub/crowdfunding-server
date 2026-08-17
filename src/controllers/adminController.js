const userService = require('../services/userService');
const User = require('../models/User');
const Campaign = require('../models/Campaign');
const Withdrawal = require('../models/Withdrawal');
const Payment = require('../models/Payment');
const Report = require('../models/Report');
const catchAsync = require('../utils/catchAsync');
const { sendSuccess } = require('../utils/responseHandler');

/**
 * GET /api/v1/admin/dashboard-stats
 * Get high-level platform analytics and metrics.
 */
const getDashboardStats = catchAsync(async (req, res) => {
  const [
    totalSupporters,
    totalCreators,
    totalAdmins,
    creditsResult,
    raisedCreditsResult,
    totalPaymentsProcessed,
    paymentsAmountResult,
    pendingCampaigns,
    approvedCampaigns,
    pendingWithdrawals,
    pendingReports,
  ] = await Promise.all([
    User.countDocuments({ role: 'supporter' }),
    User.countDocuments({ role: 'creator' }),
    User.countDocuments({ role: 'admin' }),
    User.aggregate([{ $group: { _id: null, total: { $sum: '$credits' } } }]),
    User.aggregate([{ $group: { _id: null, total: { $sum: '$raisedCredits' } } }]),
    Payment.countDocuments({ status: 'completed' }),
    Payment.aggregate([{ $match: { status: 'completed' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    Campaign.countDocuments({ status: 'pending' }),
    Campaign.countDocuments({ status: 'approved' }),
    Withdrawal.countDocuments({ status: 'pending' }),
    Report.countDocuments({ status: 'pending' }),
  ]);

  const totalCampaigns = await Campaign.countDocuments({});

  const stats = {
    totalSupporters,
    totalCreators,
    totalAdmins,
    totalAvailableCredits: creditsResult[0]?.total || 0,
    totalAvailableUserCredits: creditsResult[0]?.total || 0,
    totalCreatorRaisedCredits: raisedCreditsResult[0]?.total || 0,
    totalPaymentsProcessed,
    totalPaymentAmountUSD: paymentsAmountResult[0]?.total || 0,
    totalCampaigns,
    pendingCampaigns,
    approvedCampaigns,
    pendingWithdrawals,
    pendingReports,
  };

  return sendSuccess(res, 200, 'Admin dashboard statistics retrieved successfully', { stats });
});

/**
 * GET /api/v1/admin/users
 * Manage Users: Returns paginated user records with filters.
 */
const getUsers = catchAsync(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const { search, role } = req.query;

  const result = await userService.getUsers({ page, limit, search, role });
  return sendSuccess(res, 200, 'Users list retrieved successfully', { users: result.users }, result.pagination);
});

/**
 * PATCH /api/v1/admin/users/:id/role
 * Update user role (Validate role transition & protect primary Admin).
 */
const updateUserRole = catchAsync(async (req, res) => {
  const { role } = req.body;
  const updatedUser = await userService.updateUserRole(req.user._id, req.params.id, role);
  return sendSuccess(res, 200, 'User role updated successfully', { user: updatedUser });
});

/**
 * DELETE /api/v1/admin/users/:id
 * Remove user from platform safely without leaving orphaned financial records.
 */
const deleteUser = catchAsync(async (req, res) => {
  const result = await userService.deleteUser(req.user._id, req.params.id);
  return sendSuccess(res, 200, 'User account removed successfully', result);
});

/**
 * GET /api/v1/admin/campaigns
 * List all campaigns across all statuses for Admin management.
 */
const getAllCampaigns = catchAsync(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;

  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.category) filter.category = req.query.category;
  if (req.query.search) {
    const searchRegex = new RegExp(req.query.search, 'i');
    filter.$or = [{ title: searchRegex }, { story: searchRegex }];
  }

  const [campaigns, total] = await Promise.all([
    Campaign.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Campaign.countDocuments(filter),
  ]);

  return sendSuccess(res, 200, 'All campaigns retrieved successfully', { campaigns }, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
});

/**
 * GET /api/v1/admin/withdrawals
 * List all withdrawal requests across all statuses for Admin management.
 */
const getAllWithdrawals = catchAsync(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;

  const filter = {};
  if (req.query.status) filter.status = req.query.status;

  const [withdrawals, total] = await Promise.all([
    Withdrawal.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Withdrawal.countDocuments(filter),
  ]);

  return sendSuccess(res, 200, 'All withdrawal requests retrieved successfully', { withdrawals }, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
});

/**
 * GET /api/v1/admin/payments
 * List all platform credit purchase payments for Admin oversight.
 */
const getAllPayments = catchAsync(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;

  const filter = {};
  if (req.query.status) filter.status = req.query.status;

  const [payments, total] = await Promise.all([
    Payment.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Payment.countDocuments(filter),
  ]);

  const sanitizedPayments = payments.map((p) => ({
    id: p._id,
    userId: p.userId,
    userEmail: p.userEmail,
    packageId: p.packageId,
    credits: p.credits,
    amount: p.amount,
    currency: p.currency,
    paymentProvider: p.paymentProvider,
    stripeSessionId: p.stripeSessionId,
    status: p.status,
    createdAt: p.createdAt,
  }));

  return sendSuccess(res, 200, 'All credit purchase payments retrieved successfully', { payments: sanitizedPayments }, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
});

module.exports = {
  getDashboardStats,
  getUsers,
  updateUserRole,
  deleteUser,
  getAllCampaigns,
  getAllWithdrawals,
  getAllPayments,
};
