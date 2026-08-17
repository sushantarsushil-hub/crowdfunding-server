const dotenv = require('dotenv');
dotenv.config();

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const reportService = require('../services/reportService');
const campaignService = require('../services/campaignService');
const authService = require('../services/authService');
const User = require('../models/User');
const Campaign = require('../models/Campaign');
const Report = require('../models/Report');

async function testReportingApis() {
  console.log('🧪 Starting Campaign Reporting APIs & Moderation Test...');
  await connectDB();

  // Clean test data
  await User.deleteMany({ email: { $in: ['rep_sup@example.com', 'rep_cre@example.com', 'rep_adm@example.com'] } });
  await Campaign.deleteMany({ title: /Report Test Campaign/i });

  // 1. Create Supporter, Creator, Admin
  const { user: supporter } = await authService.registerUser({
    name: 'Report Supporter',
    email: 'rep_sup@example.com',
    password: 'Password123!',
    role: 'supporter',
  });

  const { user: creator } = await authService.registerUser({
    name: 'Report Creator',
    email: 'rep_cre@example.com',
    password: 'Password123!',
    role: 'creator',
  });

  const adminDoc = await User.create({
    name: 'Report Admin',
    email: 'rep_adm@example.com',
    passwordHash: 'Password123!',
    role: 'admin',
  });

  // 2. Test Nonexistent Campaign Reporting Block (404 Not Found)
  let nonExistentErr = null;
  try {
    await reportService.createReport({
      campaign_id: new mongoose.Types.ObjectId(),
      reason: 'This campaign does not exist at all in our database.',
      supporterUser: supporter,
    });
  } catch (err) {
    nonExistentErr = err;
  }

  console.log('✅ Nonexistent Campaign Report Blocked with 404:', nonExistentErr && nonExistentErr.statusCode === 404);
  if (!nonExistentErr || nonExistentErr.statusCode !== 404) {
    throw new Error('Reporting nonexistent campaign was improperly allowed!');
  }

  // 3. Create Approved Live Campaign
  const campaign = await campaignService.createCampaign(creator, {
    title: 'Report Test Campaign for Medical Aid',
    story: 'Test story description for report verification.',
    category: 'Medical',
    fundingGoal: 2000,
    minimumContribution: 10,
    deadline: new Date(Date.now() + 86400000 * 30).toISOString(),
    rewardInfo: 'Medical Badge',
    imageUrl: 'https://images.unsplash.com/photo-1541544741938-0af808871cc0',
  });

  await campaignService.updateCampaignStatusByAdmin(campaign.id, 'approved');

  // 4. Supporter submits report for approved campaign
  const report = await reportService.createReport({
    campaign_id: campaign.id,
    reason: 'Suspicious campaign proof documents provided by creator.',
    supporterUser: supporter,
  });

  console.log('✅ Report Submitted:', {
    id: report.id,
    campaign_id: report.campaign_id,
    campaign_title: report.campaign_title,
    reporter_id: report.reporter_id,
    reporter_name: report.reporter_name,
    reporter_email: report.reporter_email,
    reason: report.reason,
    status: report.status,
    date: report.date,
  });

  if (!report.reporter_email || report.reporter_email !== 'rep_sup@example.com' || report.status !== 'pending') {
    throw new Error('Report creation backend identity resolution failed!');
  }

  // 5. Test Duplicate/Spam Report Block (409 Conflict)
  let duplicateErr = null;
  try {
    await reportService.createReport({
      campaign_id: campaign.id,
      reason: 'Second spam report for the exact same campaign.',
      supporterUser: supporter,
    });
  } catch (err) {
    duplicateErr = err;
  }

  console.log('✅ Duplicate Report Blocked with 409:', duplicateErr && duplicateErr.statusCode === 409);
  if (!duplicateErr || duplicateErr.statusCode !== 409) {
    throw new Error('Duplicate report was improperly allowed!');
  }

  // 6. Admin lists reports
  const reportsList = await reportService.getReports({ page: 1, limit: 10 });
  console.log('✅ Admin Reports List Count:', reportsList.reports.length);

  // 7. Admin resolves report
  const resolvedReport = await reportService.resolveReport(report.id);
  console.log('✅ Report Resolved Status:', resolvedReport.status);

  // 8. Admin suspends reported campaign
  const suspendResult = await reportService.suspendReportedCampaign(report.id, adminDoc);
  console.log('✅ Admin Suspended Reported Campaign Status:', suspendResult.campaign.status);

  console.log('🎉 Campaign Reporting APIs & Anti-Spam Verification Completed Successfully!');
  process.exit(0);
}

testReportingApis().catch((err) => {
  console.error('💥 Reporting APIs Test Error:', err);
  process.exit(1);
});
