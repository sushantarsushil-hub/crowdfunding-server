const dotenv = require('dotenv');
dotenv.config();

const connectDB = require('../config/db');
const contributionService = require('../services/contributionService');
const campaignService = require('../services/campaignService');
const authService = require('../services/authService');
const User = require('../models/User');
const Campaign = require('../models/Campaign');
const Contribution = require('../models/Contribution');

async function testContributionApis() {
  console.log('🧪 Starting Contribution APIs & Credit Lifecycle Test...');
  await connectDB();

  // Clean test data
  await User.deleteMany({ email: { $in: ['contrib_sup@example.com', 'contrib_cre@example.com'] } });
  await Campaign.deleteMany({ title: /Contrib Test Campaign/i });

  // 1. Create Supporter (50 credits) & Creator (20 credits)
  const { user: supporter } = await authService.registerUser({
    name: 'Contrib Supporter',
    email: 'contrib_sup@example.com',
    password: 'Password123!',
    role: 'supporter',
  });

  const { user: creator } = await authService.registerUser({
    name: 'Contrib Creator',
    email: 'contrib_cre@example.com',
    password: 'Password123!',
    role: 'creator',
  });

  // 2. Creator creates campaign & Admin approves it
  const campaign = await campaignService.createCampaign(creator, {
    title: 'Contrib Test Campaign',
    story: 'Test campaign story',
    category: 'Education',
    fundingGoal: 500,
    minimumContribution: 10,
    deadline: new Date(Date.now() + 86400000 * 30).toISOString(),
    rewardInfo: 'Thank You Email',
    imageUrl: 'https://images.unsplash.com/photo-1541544741938-0af808871cc0',
  });

  await campaignService.updateCampaignStatusByAdmin(campaign.id, 'approved');

  // 3. Supporter submits contribution (30 credits)
  const contrib1 = await contributionService.createContribution({
    campaignId: campaign.id,
    contributionAmount: 30,
    message: 'Great cause!',
    supporterUser: supporter,
  });

  console.log('✅ Contribution 1 Created:', {
    id: contrib1.id,
    status: contrib1.status, // Must be 'pending'
    amount: contrib1.contributionAmount, // Must be 30
    supporterEmail: contrib1.supporterEmail, // Must be 'contrib_sup@example.com'
  });

  // Verify Supporter credit balance was atomically reserved (50 - 30 = 20)
  const supporterAfterContrib1 = await User.findById(supporter.id);
  console.log('✅ Supporter Reserved Credits Balance:', supporterAfterContrib1.credits);
  if (supporterAfterContrib1.credits !== 20) {
    throw new Error('Supporter credits were not reserved correctly!');
  }

  // 4. Creator approves Contribution 1
  const approvedContrib1 = await contributionService.approveContribution(contrib1.id, creator);
  console.log('✅ Contribution 1 Approved:', approvedContrib1.status);

  // Verify Campaign amountRaised (30) and Creator raisedCredits (30)
  const updatedCampaign = await Campaign.findById(campaign.id);
  const updatedCreator = await User.findById(creator.id);
  console.log('✅ Campaign Amount Raised:', updatedCampaign.amountRaised);
  console.log('✅ Creator Raised Credits:', updatedCreator.raisedCredits);

  if (updatedCampaign.amountRaised !== 30 || updatedCreator.raisedCredits !== 30) {
    throw new Error('Approval failed to update campaign amountRaised or creator raisedCredits!');
  }

  // 5. Test Double Approval Guard
  let doubleApproveError = null;
  try {
    await contributionService.approveContribution(contrib1.id, creator);
  } catch (err) {
    doubleApproveError = err;
  }
  console.log('✅ Double Approval Blocked:', doubleApproveError ? doubleApproveError.message : 'FAILED');
  if (!doubleApproveError) {
    throw new Error('Double approval was improperly allowed!');
  }

  // 6. Supporter submits Contribution 2 (15 credits) -> Supporter balance becomes 5
  const contrib2 = await contributionService.createContribution({
    campaignId: campaign.id,
    contributionAmount: 15,
    message: 'Second contribution',
    supporterUser: supporter,
  });

  const supporterAfterContrib2 = await User.findById(supporter.id);
  console.log('✅ Supporter Credits After Contrib 2:', supporterAfterContrib2.credits); // Must be 5

  // 7. Creator rejects Contribution 2 -> Supporter receives refund (5 + 15 = 20)
  const rejectedContrib2 = await contributionService.rejectContribution(contrib2.id, 'Creator cannot fulfill reward', creator);
  console.log('✅ Contribution 2 Rejected Status:', rejectedContrib2.status);

  const supporterAfterRefund = await User.findById(supporter.id);
  console.log('✅ Supporter Credits After Rejection Refund:', supporterAfterRefund.credits); // Must be 20
  if (supporterAfterRefund.credits !== 20) {
    throw new Error('Rejection refund failed to return credits to supporter!');
  }

  // 8. Test Double Rejection Guard
  let doubleRejectError = null;
  try {
    await contributionService.rejectContribution(contrib2.id, 'Second rejection attempt', creator);
  } catch (err) {
    doubleRejectError = err;
  }
  console.log('✅ Double Rejection Blocked:', doubleRejectError ? doubleRejectError.message : 'FAILED');
  if (!doubleRejectError) {
    throw new Error('Double rejection was improperly allowed!');
  }

  console.log('🎉 Contribution APIs & Credit Lifecycle Verification Completed Successfully!');
  process.exit(0);
}

testContributionApis().catch((err) => {
  console.error('💥 Contribution APIs Test Error:', err);
  process.exit(1);
});
