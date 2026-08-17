const dotenv = require('dotenv');
dotenv.config();

const connectDB = require('../config/db');
const campaignService = require('../services/campaignService');
const authService = require('../services/authService');
const Campaign = require('../models/Campaign');
const User = require('../models/User');

async function testCampaignApis() {
  console.log('🧪 Starting Campaign APIs Test...');
  await connectDB();

  // Clean test users & campaigns
  await User.deleteMany({ email: { $in: ['campaign_creator@example.com', 'campaign_admin@example.com'] } });
  await Campaign.deleteMany({ title: /Test Campaign/i });

  // 1. Register Creator & Admin
  const { user: creator } = await authService.registerUser({
    name: 'Campaign Creator',
    email: 'campaign_creator@example.com',
    password: 'Password123!',
    role: 'creator',
  });

  const adminDoc = await User.create({
    name: 'Campaign Admin',
    email: 'campaign_admin@example.com',
    passwordHash: 'Password123!',
    role: 'admin',
  });

  // 2. Creator Creates Campaign (must start as pending, amountRaised = 0)
  const newCampaign = await campaignService.createCampaign(creator, {
    title: 'Test Campaign for Clean Water',
    story: 'Providing clean water filters to local schools.',
    category: 'Community',
    fundingGoal: 1000,
    minimumContribution: 10,
    deadline: new Date(Date.now() + 86400000 * 30).toISOString(),
    rewardInfo: 'Digital Thank You Certificate',
    imageUrl: 'https://images.unsplash.com/photo-1541544741938-0af808871cc0',
    creator_email: 'forged_hacker@example.com', // Attempted forgery
  });

  console.log('✅ Campaign Created:', {
    id: newCampaign.id,
    title: newCampaign.title,
    status: newCampaign.status, // Must be 'pending'
    amountRaised: newCampaign.amountRaised, // Must be 0
    creatorEmail: newCampaign.creatorEmail, // Must be 'campaign_creator@example.com'
  });

  if (newCampaign.status !== 'pending' || newCampaign.amountRaised !== 0 || newCampaign.creatorEmail === 'forged_hacker@example.com') {
    throw new Error('Campaign creation security rules violated!');
  }

  // 3. Test Public Feed (Pending campaign must NOT be visible)
  const publicFeed1 = await campaignService.getPublicCampaigns({});
  const foundPending = publicFeed1.campaigns.find((c) => c.id.toString() === newCampaign.id.toString());
  console.log('✅ Public Feed Check (Pending hidden):', foundPending ? 'FAILED' : 'SUCCESS');
  if (foundPending) {
    throw new Error('Public feed returned a pending campaign!');
  }

  // 4. Admin Approves Campaign
  const approvedCampaign = await campaignService.updateCampaignStatusByAdmin(newCampaign.id, 'approved');
  console.log('✅ Admin Approved Campaign Status:', approvedCampaign.status);

  // 5. Test Public Feed (Approved active campaign MUST be visible)
  const publicFeed2 = await campaignService.getPublicCampaigns({});
  const foundApproved = publicFeed2.campaigns.find((c) => c.id.toString() === newCampaign.id.toString());
  console.log('✅ Public Feed Check (Approved visible):', foundApproved ? 'SUCCESS' : 'FAILED');
  if (!foundApproved) {
    throw new Error('Public feed did not return approved active campaign!');
  }

  // 6. Creator Updates Campaign (Only title, story, rewardInfo)
  const updatedCampaign = await campaignService.updateCampaignByCreator(newCampaign.id, creator, {
    title: 'Test Campaign for Clean Water - Updated Title',
    fundingGoal: 99999, // Attempted goal tampering
  });
  console.log('✅ Creator Update Check:', {
    title: updatedCampaign.title,
    fundingGoal: updatedCampaign.fundingGoal, // Must remain 1000
  });

  // 7. Creator Deletes Campaign (Cascade refunds)
  const deleteResult = await campaignService.deleteCampaignAndRefund(newCampaign.id, creator);
  console.log('✅ Campaign Deletion & Refund Check:', deleteResult);

  console.log('🎉 Campaign APIs Verification Completed Successfully!');
  process.exit(0);
}

testCampaignApis().catch((err) => {
  console.error('💥 Campaign APIs Test Error:', err);
  process.exit(1);
});
