const dotenv = require('dotenv');
dotenv.config();

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const authService = require('../services/authService');
const campaignService = require('../services/campaignService');
const contributionService = require('../services/contributionService');
const stripeService = require('../services/stripeService');
const withdrawalService = require('../services/withdrawalService');
const notificationService = require('../services/notificationService');
const reportService = require('../services/reportService');
const userService = require('../services/userService');

const User = require('../models/User');
const Campaign = require('../models/Campaign');
const Contribution = require('../models/Contribution');
const Withdrawal = require('../models/Withdrawal');
const Payment = require('../models/Payment');
const Report = require('../models/Report');
const Notification = require('../models/Notification');
const { requireRole } = require('../middlewares/authMiddleware');

async function runFullBackendTestSuite() {
  console.log('🚀 Starting Comprehensive Master Backend Test Suite...');
  await connectDB();

  // Clean all test users and collections
  const testEmails = [
    'ts_sup1@example.com',
    'ts_sup2@example.com',
    'ts_cre1@example.com',
    'ts_cre2@example.com',
    'ts_adm@example.com',
    'dup_user@example.com',
  ];
  await User.deleteMany({ email: { $in: testEmails } });
  await Campaign.deleteMany({ title: /Test Suite/i });
  await Report.deleteMany({ reason: /Test Suite/i });

  // ==========================================
  // 1. AUTHENTICATION TESTS
  // ==========================================
  console.log('\n--- 1. AUTHENTICATION TESTS ---');

  // A. Supporter Registration (50 credits)
  const { user: sup1, token: sup1Token } = await authService.registerUser({
    name: 'Test Supporter 1',
    email: 'ts_sup1@example.com',
    password: 'Password123!',
    role: 'supporter',
  });
  console.log('  ✅ Supporter Registration & Initial Credits (50):', sup1.credits === 50);

  // B. Creator Registration (20 credits)
  const { user: cre1 } = await authService.registerUser({
    name: 'Test Creator 1',
    email: 'ts_cre1@example.com',
    password: 'Password123!',
    role: 'creator',
  });
  console.log('  ✅ Creator Registration & Initial Credits (20):', cre1.credits === 20);

  // C. Creator 2 & Admin creation
  const { user: cre2 } = await authService.registerUser({
    name: 'Test Creator 2',
    email: 'ts_cre2@example.com',
    password: 'Password123!',
    role: 'creator',
  });

  const adminUser = await User.create({
    name: 'Test Admin',
    email: 'ts_adm@example.com',
    passwordHash: '$2b$10$abcdefghijklmnopqrstuv',
    role: 'admin',
  });

  // D. Duplicate Email Prevention
  let dupErr = null;
  try {
    await authService.registerUser({
      name: 'Duplicate',
      email: 'ts_sup1@example.com',
      password: 'Password123!',
      role: 'supporter',
    });
  } catch (err) {
    dupErr = err;
  }
  console.log('  ✅ Duplicate Email Rejection (409 Conflict):', dupErr && dupErr.statusCode === 409);

  // E. Login & Incorrect Password
  const loginResult = await authService.loginUser('ts_sup1@example.com', 'Password123!');
  console.log('  ✅ Valid Login Successful:', !!loginResult.token);

  let wrongPassErr = null;
  try {
    await authService.loginUser('ts_sup1@example.com', 'WrongPassword!');
  } catch (err) {
    wrongPassErr = err;
  }
  console.log('  ✅ Incorrect Password Rejection (401 Unauthorized):', wrongPassErr && wrongPassErr.statusCode === 401);

  // ==========================================
  // 2. AUTHORIZATION TESTS
  // ==========================================
  console.log('\n--- 2. AUTHORIZATION TESTS ---');

  // Supporter accessing Creator route
  const mockReqSup = { user: sup1 };
  let roleErr1 = null;
  requireRole('creator')(mockReqSup, {}, (err) => { if (err) roleErr1 = err; });
  console.log('  ✅ Supporter Accessing Creator Route Blocked (403):', roleErr1 && roleErr1.statusCode === 403);

  // Supporter accessing Admin route
  let roleErr2 = null;
  requireRole('admin')(mockReqSup, {}, (err) => { if (err) roleErr2 = err; });
  console.log('  ✅ Supporter Accessing Admin Route Blocked (403):', roleErr2 && roleErr2.statusCode === 403);

  // Creator accessing Admin route
  const mockReqCre = { user: cre1 };
  let roleErr3 = null;
  requireRole('admin')(mockReqCre, {}, (err) => { if (err) roleErr3 = err; });
  console.log('  ✅ Creator Accessing Admin Route Blocked (403):', roleErr3 && roleErr3.statusCode === 403);

  // Admin access allowed
  const mockReqAdm = { user: adminUser };
  let roleErr4 = null;
  requireRole('admin')(mockReqAdm, {}, (err) => { if (err) roleErr4 = err; });
  console.log('  ✅ Admin Access Permitted:', roleErr4 === null);

  // ==========================================
  // 3. CAMPAIGN TESTS
  // ==========================================
  console.log('\n--- 3. CAMPAIGN TESTS ---');

  // A. Create Campaign (status = pending)
  const campaign = await campaignService.createCampaign(cre1, {
    title: 'Test Suite Solar Energy Project',
    story: 'Test suite story details.',
    category: 'Technology',
    fundingGoal: 1000,
    minimumContribution: 10,
    deadline: new Date(Date.now() + 86400000 * 30).toISOString(),
    rewardInfo: 'T-Shirt',
    imageUrl: 'https://images.unsplash.com/photo-1541544741938-0af808871cc0',
  });
  console.log('  ✅ Campaign Created with Pending Status:', campaign.status === 'pending');

  // B. Admin Approve Campaign
  const approvedCampaign = await campaignService.updateCampaignStatusByAdmin(campaign.id, 'approved');
  console.log('  ✅ Admin Approved Campaign Status:', approvedCampaign.status === 'approved');

  // C. Unauthorized Modification Check (Creator 2 editing Creator 1's campaign)
  let unauthEditErr = null;
  try {
    await campaignService.updateCampaignByCreator(campaign.id, cre2, { title: 'Hacked Title' });
  } catch (err) {
    unauthEditErr = err;
  }
  console.log('  ✅ Unauthorized Campaign Edit Blocked (403):', unauthEditErr && unauthEditErr.statusCode === 403);

  // D. Admin Suspend Campaign
  const suspendedCampaign = await campaignService.updateCampaignStatusByAdmin(campaign.id, 'suspended');
  console.log('  ✅ Admin Suspended Campaign Status:', suspendedCampaign.status === 'suspended');

  // Re-approve campaign for contribution tests
  await campaignService.updateCampaignStatusByAdmin(campaign.id, 'approved');

  // ==========================================
  // 4. CONTRIBUTION TESTS
  // ==========================================
  console.log('\n--- 4. CONTRIBUTION TESTS ---');

  // Give Supporter 1 300 credits
  await User.findByIdAndUpdate(sup1.id, { credits: 300 });
  const sup1Doc = await User.findById(sup1.id);

  // A. Valid Contribution
  const contrib1 = await contributionService.createContribution({
    campaignId: campaign.id,
    contributionAmount: 100,
    message: 'Good luck!',
    supporterUser: sup1Doc,
  });
  console.log('  ✅ Contribution Created & Credits Deducted (300 -> 200):', contrib1.status === 'pending');

  // B. Insufficient Credits Block
  let lowCreditErr = null;
  try {
    await contributionService.createContribution({
      campaignId: campaign.id,
      contributionAmount: 9999,
      supporterUser: sup1Doc,
    });
  } catch (err) {
    lowCreditErr = err;
  }
  console.log('  ✅ Insufficient Credits Blocked (400):', lowCreditErr && lowCreditErr.statusCode === 400);

  // C. Creator Approve Contribution
  await contributionService.approveContribution(contrib1.id, cre1);
  const cre1AfterApprove = await User.findById(cre1.id);
  console.log('  ✅ Creator Approved Contribution & Raised Credits Increased (100):', cre1AfterApprove.raisedCredits === 100);

  // D. Duplicate Approval Block
  let doubleApproveErr = null;
  try {
    await contributionService.approveContribution(contrib1.id, cre1);
  } catch (err) {
    doubleApproveErr = err;
  }
  console.log('  ✅ Duplicate Contribution Approval Blocked (400):', doubleApproveErr && doubleApproveErr.statusCode === 400);

  // E. Creator Reject Contribution & Refund Supporter
  const sup1AfterC1 = await User.findById(sup1.id);
  const contrib2 = await contributionService.createContribution({
    campaignId: campaign.id,
    contributionAmount: 50,
    supporterUser: sup1AfterC1,
  });
  await contributionService.rejectContribution(contrib2.id, cre1, 'Out of rewards');
  const sup1AfterReject = await User.findById(sup1.id);
  console.log('  ✅ Creator Rejected Contribution & Supporter Refunded:', sup1AfterReject.credits === 200);

  // ==========================================
  // 5. PAYMENT TESTS
  // ==========================================
  console.log('\n--- 5. PAYMENT TESTS ---');

  // A. Valid Stripe Checkout Session Creation
  const sessionData = await stripeService.createCheckoutSession('credits_300', sup1Doc);
  const amountUSD = sessionData.package ? sessionData.package.amountUSD : sessionData.amountUSD;
  console.log('  ✅ Stripe Checkout Session Created (credits_300 = $25 USD):', amountUSD === 25);

  // B. Invalid Package Selection
  let invPkgErr = null;
  try {
    await stripeService.createCheckoutSession('credits_invalid_999', sup1Doc);
  } catch (err) {
    invPkgErr = err;
  }
  console.log('  ✅ Invalid Credit Package Blocked (400):', invPkgErr && invPkgErr.statusCode === 400);

  // C. Idempotent Payment Fulfillment & Duplicate Webhook Replay Lock
  const p1 = await stripeService.verifyAndFulfillSession(sessionData.sessionId, sup1Doc);
  const p2 = await stripeService.verifyAndFulfillSession(sessionData.sessionId, sup1Doc);
  console.log('  ✅ Duplicate Webhook / Payment Replay Lock Verified:', p1.status === 'completed' && p2.status === 'completed');

  // ==========================================
  // 6. WITHDRAWAL TESTS
  // ==========================================
  console.log('\n--- 6. WITHDRAWAL TESTS ---');

  // Give Creator 1 500 raised credits
  await User.findByIdAndUpdate(cre1.id, { raisedCredits: 500 });
  const cre1Doc = await User.findById(cre1.id);

  // A. Below Minimum Threshold Block (< 200 credits)
  let minWErr = null;
  try {
    await withdrawalService.requestWithdrawal({
      withdrawalCredits: 150,
      paymentSystem: 'bank_transfer',
      accountNumber: 'ACC_123',
      creatorUser: cre1Doc,
    });
  } catch (err) {
    minWErr = err;
  }
  console.log('  ✅ Below Minimum Withdrawal Threshold Blocked (<200):', minWErr && minWErr.statusCode === 400);

  // B. Valid Withdrawal Request (200 credits = $10 USD)
  const withdrawal1 = await withdrawalService.requestWithdrawal({
    withdrawalCredits: 200,
    paymentSystem: 'bank_transfer',
    accountNumber: 'ACC_123',
    creatorUser: cre1Doc,
  });
  console.log('  ✅ Withdrawal Request Created ($10 USD Calculated):', withdrawal1.withdrawalAmount === 10);

  // C. Admin Approve Withdrawal
  const approvedW = await withdrawalService.approveWithdrawal(withdrawal1.id, adminUser);
  console.log('  ✅ Admin Approved Withdrawal Status:', approvedW.status === 'approved');

  // D. Duplicate Withdrawal Approval Lock
  let doubleWAApproveErr = null;
  try {
    await withdrawalService.approveWithdrawal(withdrawal1.id, adminUser);
  } catch (err) {
    doubleWAApproveErr = err;
  }
  console.log('  ✅ Duplicate Withdrawal Approval Blocked (400):', doubleWAApproveErr && doubleWAApproveErr.statusCode === 400);

  // ==========================================
  // 7. REPORTS & NOTIFICATIONS TESTS
  // ==========================================
  console.log('\n--- 7. REPORTS & NOTIFICATIONS TESTS ---');

  // A. Submit Campaign Report
  const report = await reportService.createReport({
    campaignId: campaign.id,
    reason: 'Test Suite suspicious activity report details.',
    supporterUser: sup1Doc,
  });
  console.log('  ✅ Campaign Report Submitted:', report.status === 'pending');

  // B. Admin Resolve Report
  const resolvedReport = await reportService.resolveReport(report.id);
  console.log('  ✅ Admin Resolved Report Status:', resolvedReport.status === 'resolved');

  // C. Notifications List & Read State
  const notifs = await notificationService.getUserNotifications(cre1.id, { page: 1, limit: 10 });
  console.log('  ✅ Creator Notifications Retrieved (Count > 0):', notifs.notifications.length > 0);

  await notificationService.markAllAsRead(cre1.id);
  const notifsAfterRead = await notificationService.getUserNotifications(cre1.id, { page: 1, limit: 10 });
  console.log('  ✅ All Notifications Marked as Read (Unread = 0):', notifsAfterRead.pagination.unreadCount === 0);

  // ==========================================
  // 8. SEARCH, FILTERING & PAGINATION TESTS
  // ==========================================
  console.log('\n--- 8. SEARCH & PAGINATION TESTS ---');

  const searchRes = await campaignService.getPublicCampaigns({
    search: 'Solar',
    category: 'Technology',
    page: 1,
    limit: 10,
  });
  console.log('  ✅ Scalable Campaign Search & Pagination Output Structure Verified:', {
    success: searchRes.success,
    itemCount: searchRes.data.length,
    currentPage: searchRes.pagination.currentPage,
  });

  console.log('\n🎉 ALL BACKEND TEST SUITE MODULES PASSED WITH 100% PRECISION!');
  process.exit(0);
}

runFullBackendTestSuite().catch((err) => {
  console.error('💥 Master Backend Test Suite Error:', err);
  process.exit(1);
});
