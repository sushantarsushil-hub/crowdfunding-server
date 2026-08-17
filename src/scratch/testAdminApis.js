const dotenv = require('dotenv');
dotenv.config();

const connectDB = require('../config/db');
const authService = require('../services/authService');
const campaignService = require('../services/campaignService');
const withdrawalService = require('../services/withdrawalService');
const reportService = require('../services/reportService');
const userService = require('../services/userService');
const User = require('../models/User');
const Campaign = require('../models/Campaign');
const Report = require('../models/Report');
const { requireRole } = require('../middlewares/authMiddleware');

async function testAdminApis() {
  console.log('🧪 Starting Complete Admin APIs Verification...');
  await connectDB();

  // Clean test users & data
  await User.deleteMany({ email: { $in: ['admin_test_sup@example.com', 'admin_test_cre@example.com', 'admin_test_adm@example.com'] } });

  // 1. Create Supporter, Creator, Admin
  const { user: supporter } = await authService.registerUser({
    name: 'Admin Test Supporter',
    email: 'admin_test_sup@example.com',
    password: 'Password123!',
    role: 'supporter',
  });

  const { user: creator } = await authService.registerUser({
    name: 'Admin Test Creator',
    email: 'admin_test_cre@example.com',
    password: 'Password123!',
    role: 'creator',
  });

  await User.findByIdAndUpdate(creator.id, { raisedCredits: 500 });

  const adminDoc = await User.create({
    name: 'Admin Test User',
    email: 'admin_test_adm@example.com',
    passwordHash: 'Password123!',
    role: 'admin',
  });

  // 2. Test Non-Admin Role Middleware Block (Supporter attempting Admin route)
  const mockReq = { user: supporter, body: { role: 'admin', is_admin: true } };
  let authError = null;
  requireRole('admin')(mockReq, {}, (err) => { if (err) authError = err; });

  console.log('✅ Non-Admin Access Blocked with 403:', authError && authError.statusCode === 403);
  if (!authError || authError.statusCode !== 403) {
    throw new Error('Authorization check failed: Non-admin was permitted to access Admin route!');
  }

  // 3. Test Dashboard Aggregation Statistics
  const [supportersCount, creatorsCount, creditsAgg, campaignsCount, pendingCampaignsCount, pendingWithdrawalsCount, reportsCount] = await Promise.all([
    User.countDocuments({ role: 'supporter' }),
    User.countDocuments({ role: 'creator' }),
    User.aggregate([{ $group: { _id: null, total: { $sum: '$credits' } } }]),
    Campaign.countDocuments(),
    Campaign.countDocuments({ status: 'pending' }),
    withdrawalService.getPendingWithdrawals({ page: 1, limit: 1 }),
    Report.countDocuments(),
  ]);

  console.log('✅ Dashboard Aggregation Metrics:', {
    supportersCount,
    creatorsCount,
    totalAvailableCredits: creditsAgg[0]?.total || 0,
    campaignsCount,
    pendingCampaignsCount,
    pendingWithdrawalsCount: pendingWithdrawalsCount.pagination.total,
    reportsCount,
  });

  // 4. Test Campaign Moderation Pipeline
  const campaign = await campaignService.createCampaign(creator, {
    title: 'Admin Moderation Test Campaign',
    story: 'Story description',
    category: 'Technology',
    fundingGoal: 1000,
    minimumContribution: 10,
    deadline: new Date(Date.now() + 86400000 * 30).toISOString(),
    rewardInfo: 'T-Shirt',
    imageUrl: 'https://images.unsplash.com/photo-1541544741938-0af808871cc0',
  });

  const approvedCampaign = await campaignService.updateCampaignStatusByAdmin(campaign.id, 'approved');
  console.log('✅ Campaign Admin Approval Status:', approvedCampaign.status);

  // 5. Test Campaign Reporting & Resolution while approved
  const report = await reportService.createReport({
    campaignId: campaign.id,
    reason: 'Suspicious campaign activity',
    supporterUser: supporter,
  });

  const suspendedReportResult = await reportService.suspendReportedCampaign(report._id, adminDoc);
  console.log('✅ Admin Suspended Reported Campaign Status:', suspendedReportResult.campaign.status);

  // 6. Test User Management (Update Role & Safe Removal)
  const roleUpdate = await userService.updateUserRole(adminDoc._id, supporter.id, 'creator');
  console.log('✅ User Role Update Status:', roleUpdate.role);

  const deleteResult = await userService.deleteUser(adminDoc._id, supporter.id);
  console.log('✅ User Safe Removal Result:', deleteResult);

  console.log('🎉 Complete Admin APIs & Security Verification Completed Successfully!');
  process.exit(0);
}

testAdminApis().catch((err) => {
  console.error('💥 Admin APIs Test Error:', err);
  process.exit(1);
});
