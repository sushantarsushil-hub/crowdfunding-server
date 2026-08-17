const express = require('express');
const {
  getPendingCampaigns,
  approveCampaign,
  rejectCampaign,
  suspendCampaign,
  deleteCampaignByAdmin,
} = require('../controllers/adminCampaignController');
const {
  getPendingWithdrawals,
  approveWithdrawal,
  rejectWithdrawal,
} = require('../controllers/withdrawalController');
const {
  getReports,
  resolveReport,
  suspendCampaign: suspendCampaignFromReport,
  deleteCampaignFromReport,
} = require('../controllers/reportController');
const {
  getDashboardStats,
  getUsers,
  updateUserRole,
  deleteUser,
  getAllCampaigns,
  getAllWithdrawals,
  getAllPayments,
} = require('../controllers/adminController');
const { rejectCampaignValidator } = require('../validators/campaignValidator');
const { rejectWithdrawalValidator } = require('../validators/withdrawalValidator');
const { updateUserRoleValidator } = require('../validators/adminValidator');
const validate = require('../middlewares/validationMiddleware');
const { protect, requireRole } = require('../middlewares/authMiddleware');

const router = express.Router();

// Apply protect and requireRole('admin') to all admin routes
router.use(protect, requireRole('admin'));

/**
 * @route   GET /api/v1/admin/dashboard-stats
 * @desc    Get platform analytics & metrics
 * @access  Private (Admin)
 */
router.get('/dashboard-stats', getDashboardStats);

/**
 * @route   GET /api/v1/admin/users
 * @desc    Get paginated users list for management
 * @access  Private (Admin)
 */
router.get('/users', getUsers);

/**
 * @route   PATCH /api/v1/admin/users/:id/role
 * @desc    Update user role
 * @access  Private (Admin)
 */
router.patch('/users/:id/role', updateUserRoleValidator, validate, updateUserRole);

/**
 * @route   DELETE /api/v1/admin/users/:id
 * @desc    Delete user account
 * @access  Private (Admin)
 */
router.delete('/users/:id', deleteUser);

/**
 * @route   GET /api/v1/admin/campaigns
 * @desc    List all campaigns across all statuses
 * @access  Private (Admin)
 */
router.get('/campaigns', getAllCampaigns);

/**
 * @route   GET /api/v1/admin/campaigns/pending
 * @desc    List all pending campaigns for Admin review
 * @access  Private (Admin)
 */
router.get('/campaigns/pending', getPendingCampaigns);

/**
 * @route   PATCH /api/v1/admin/campaigns/:id/approve
 * @desc    Approve a pending campaign
 * @access  Private (Admin)
 */
router.patch('/campaigns/:id/approve', approveCampaign);

/**
 * @route   PATCH /api/v1/admin/campaigns/:id/reject
 * @desc    Reject a pending campaign
 * @access  Private (Admin)
 */
router.patch('/campaigns/:id/reject', rejectCampaignValidator, validate, rejectCampaign);

/**
 * @route   PATCH /api/v1/admin/campaigns/:id/suspend
 * @desc    Suspend an active campaign
 * @access  Private (Admin)
 */
router.patch('/campaigns/:id/suspend', suspendCampaign);

/**
 * @route   DELETE /api/v1/admin/campaigns/:id
 * @desc    Delete any campaign as Admin and refund supporters
 * @access  Private (Admin)
 */
router.delete('/campaigns/:id', deleteCampaignByAdmin);

/**
 * @route   GET /api/v1/admin/payments
 * @desc    List all credit purchase payments across all users
 * @access  Private (Admin)
 */
router.get('/payments', getAllPayments);

/**
 * @route   GET /api/v1/admin/withdrawals
 * @desc    List all withdrawal requests across all creators
 * @access  Private (Admin)
 */
router.get('/withdrawals', getAllWithdrawals);

/**
 * @route   GET /api/v1/admin/withdrawals/pending
 * @desc    List all pending withdrawal requests for Admin review
 * @access  Private (Admin)
 */
router.get('/withdrawals/pending', getPendingWithdrawals);

/**
 * @route   PATCH /api/v1/admin/withdrawals/:id/approve
 * @desc    Approve a pending withdrawal request
 * @access  Private (Admin)
 */
router.patch('/withdrawals/:id/approve', approveWithdrawal);

/**
 * @route   PATCH /api/v1/admin/withdrawals/:id/reject
 * @desc    Reject a pending withdrawal request (Returns reserved credits)
 * @access  Private (Admin)
 */
router.patch('/withdrawals/:id/reject', rejectWithdrawalValidator, validate, rejectWithdrawal);

/**
 * @route   GET /api/v1/admin/reports
 * @desc    List all campaign reports for Admin review
 * @access  Private (Admin)
 */
router.get('/reports', getReports);

/**
 * @route   PATCH /api/v1/admin/reports/:id/resolve
 * @desc    Admin resolves a report
 * @access  Private (Admin)
 */
router.patch('/reports/:id/resolve', resolveReport);

/**
 * @route   PATCH /api/v1/admin/reports/:id/suspend
 * @route   POST /api/v1/admin/reports/:id/suspend-campaign
 * @desc    Admin suspends reported campaign and resolves report
 * @access  Private (Admin)
 */
router.patch('/reports/:id/suspend', suspendCampaignFromReport);
router.post('/reports/:id/suspend-campaign', suspendCampaignFromReport);

/**
 * @route   DELETE /api/v1/admin/reports/:id/campaign
 * @desc    Admin deletes reported campaign and refunds supporters
 * @access  Private (Admin)
 */
router.delete('/reports/:id/campaign', deleteCampaignFromReport);

module.exports = router;
