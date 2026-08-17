const WithdrawalService = require('../services/withdrawalService');
const catchAsync = require('../utils/catchAsync');
const { sendSuccess } = require('../utils/responseHandler');

/**
 * Controller for Creator Withdrawal and Admin Payout Moderation Endpoints
 */

// POST /api/v1/withdrawals - Creator requests payout of raised credits (Min 200 credits)
const requestWithdrawal = catchAsync(async (req, res) => {
  const { withdrawal_credit, withdrawalCredits, payment_system, paymentSystem, account_number, accountNumber } = req.body;

  const withdrawal = await WithdrawalService.requestWithdrawal({
    withdrawal_credit,
    withdrawalCredits,
    payment_system,
    paymentSystem,
    account_number,
    accountNumber,
    creatorUser: req.user,
  });

  return sendSuccess(res, 201, 'Withdrawal request submitted successfully and is pending Admin review', { withdrawal });
});

// GET /api/v1/withdrawals/my-withdrawals - Get Creator's withdrawal request history
const getMyWithdrawals = catchAsync(async (req, res) => {
  const { page = 1, limit = 10, status } = req.query;
  const result = await WithdrawalService.getCreatorWithdrawals(req.user.id, { page: Number(page), limit: Number(limit), status });
  return sendSuccess(res, 200, 'Withdrawal request history retrieved successfully', { withdrawals: result.withdrawals }, result.pagination);
});

// GET /api/v1/admin/withdrawals/pending - List pending withdrawal requests for Admin
const getPendingWithdrawals = catchAsync(async (req, res) => {
  const { page = 1, limit = 10 } = req.query;
  const result = await WithdrawalService.getPendingWithdrawals({ page: Number(page), limit: Number(limit) });
  return sendSuccess(res, 200, 'Pending withdrawal requests retrieved successfully', { withdrawals: result.withdrawals }, result.pagination);
});

// PATCH /api/v1/admin/withdrawals/:id/approve - Admin approves withdrawal request
const approveWithdrawal = catchAsync(async (req, res) => {
  const withdrawal = await WithdrawalService.approveWithdrawal(req.params.id, req.user);
  return sendSuccess(res, 200, 'Withdrawal request approved successfully', { withdrawal });
});

// PATCH /api/v1/admin/withdrawals/:id/reject - Admin rejects withdrawal request and releases reserved credits
const rejectWithdrawal = catchAsync(async (req, res) => {
  const { rejectionReason = '' } = req.body;
  const withdrawal = await WithdrawalService.rejectWithdrawal(req.params.id, rejectionReason, req.user);
  return sendSuccess(res, 200, 'Withdrawal request rejected and reserved credits released back to Creator', { withdrawal });
});

module.exports = {
  requestWithdrawal,
  getMyWithdrawals,
  getPendingWithdrawals,
  approveWithdrawal,
  rejectWithdrawal,
};
