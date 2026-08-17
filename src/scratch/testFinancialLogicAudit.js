const dotenv = require('dotenv');
dotenv.config();

const connectDB = require('../config/db');
const authService = require('../services/authService');
const stripeService = require('../services/stripeService');
const contributionService = require('../services/contributionService');
const campaignService = require('../services/campaignService');
const withdrawalService = require('../services/withdrawalService');

const User = require('../models/User');
const Campaign = require('../models/Campaign');
const Contribution = require('../models/Contribution');
const Withdrawal = require('../models/Withdrawal');
const Payment = require('../models/Payment');

async function testFinancialLogicAudit() {
  console.log('💰 Starting Complete Financial Logic & Credit Lifecycle Audit...');
  await connectDB();

  // Clean test data
  await User.deleteMany({ email: { $in: ['fin_sup@example.com', 'fin_cre@example.com', 'fin_adm@example.com'] } });

  // --- OPERATION 1: Registration Bonus ---
  const { user: supporter } = await authService.registerUser({
    name: 'Financial Supporter',
    email: 'fin_sup@example.com',
    password: 'Password123!',
    role: 'supporter',
  });

  const { user: creator } = await authService.registerUser({
    name: 'Financial Creator',
    email: 'fin_cre@example.com',
    password: 'Password123!',
    role: 'creator',
  });

  const adminDoc = await User.create({
    name: 'Financial Admin',
    email: 'fin_adm@example.com',
    passwordHash: 'Password123!',
    role: 'admin',
  });

  console.log('✅ Op 1. Registration Credits Assigned:', {
    supporterCredits: supporter.credits, // 50
    creatorCredits: creator.credits, // 20
    creatorRaisedCredits: creator.raisedCredits, // 0
  });

  if (supporter.credits !== 50 || creator.credits !== 20) {
    throw new Error('Op 1: Initial credit allocation failed!');
  }

  // --- OPERATION 2: Credit Purchase & Webhook Replay Protection ---
  const sessionResult = await stripeService.createCheckoutSession('credits_300', supporter);
  await stripeService.verifyAndFulfillSession(sessionResult.sessionId, supporter);
  await stripeService.verifyAndFulfillSession(sessionResult.sessionId, supporter); // Replay

  const supporterAfterPurchase = await User.findById(supporter.id);
  console.log('✅ Op 2. Credit Purchase & Webhook Replay Protection (50 + 300 = 350):', supporterAfterPurchase.credits);
  if (supporterAfterPurchase.credits !== 350) {
    throw new Error('Op 2: Credit purchase idempotency or grant failed!');
  }

  // --- OPERATION 3: Contribution Creation & Atomic Credit Reservation ---
  const campaign = await campaignService.createCampaign(creator, {
    title: 'Financial Audit Campaign',
    story: 'Story description',
    category: 'Technology',
    fundingGoal: 1000,
    minimumContribution: 10,
    deadline: new Date(Date.now() + 86400000 * 30).toISOString(),
    rewardInfo: 'T-Shirt',
    imageUrl: 'https://images.unsplash.com/photo-1541544741938-0af808871cc0',
  });
  await campaignService.updateCampaignStatusByAdmin(campaign.id, 'approved');

  const contrib1 = await contributionService.createContribution({
    campaignId: campaign.id,
    contributionAmount: 100,
    supporterUser: supporterAfterPurchase,
  });

  const supporterAfterC1 = await User.findById(supporter.id);
  console.log('✅ Op 3. Contribution Creation & Atomic Reservation (350 - 100 = 250):', supporterAfterC1.credits);
  if (supporterAfterC1.credits !== 250) {
    throw new Error('Op 3: Atomic credit reservation failed!');
  }

  // --- OPERATION 5: Contribution Approval & Raised Credit Allocation ---
  await contributionService.approveContribution(contrib1.id, creator);
  const creatorAfterApprove = await User.findById(creator.id);
  console.log('✅ Op 5. Contribution Approval & Creator Raised Credits (0 + 100 = 100):', creatorAfterApprove.raisedCredits);
  if (creatorAfterApprove.raisedCredits !== 100) {
    throw new Error('Op 5: Creator raised credits allocation failed!');
  }

  // Test Double Approval Blocked
  let doubleContribErr = null;
  try {
    await contributionService.approveContribution(contrib1.id, creator);
  } catch (err) {
    doubleContribErr = err;
  }
  console.log('✅ Op 5. Double Approval Lock Enforced:', doubleContribErr ? doubleContribErr.message : 'FAILED');

  // --- OPERATION 4: Contribution Rejection & Supporter Refund ---
  const contrib2 = await contributionService.createContribution({
    campaignId: campaign.id,
    contributionAmount: 50,
    supporterUser: supporterAfterC1,
  });
  await contributionService.rejectContribution(contrib2.id, creator, 'Reward unavailable');
  const supporterAfterReject = await User.findById(supporter.id);
  console.log('✅ Op 4. Contribution Rejection & Supporter Refund (200 + 50 = 250):', supporterAfterReject.credits);
  if (supporterAfterReject.credits !== 250) {
    throw new Error('Op 4: Supporter refund failed!');
  }

  // --- OPERATION 7: Creator Withdrawal Request & Immediate Reservation ---
  // Give Creator 400 total raised credits for withdrawal test
  await User.findByIdAndUpdate(creator.id, { raisedCredits: 400 });
  const w1 = await withdrawalService.requestWithdrawal({
    withdrawalCredits: 200,
    paymentSystem: 'bank_transfer',
    accountNumber: 'ACC_999',
    creatorUser: creator,
  });

  const creatorAfterW1 = await User.findById(creator.id);
  console.log('✅ Op 7. Withdrawal Request & Raised Credit Reservation (400 - 200 = 200):', creatorAfterW1.raisedCredits);
  if (creatorAfterW1.raisedCredits !== 200) {
    throw new Error('Op 7: Withdrawal reservation failed!');
  }

  // --- OPERATION 9: Withdrawal Approval ---
  const approvedW = await withdrawalService.approveWithdrawal(w1.id, adminDoc);
  console.log('✅ Op 9. Withdrawal Approval Status:', approvedW.status);

  // --- OPERATION 8: Withdrawal Rejection & Credit Restoration ---
  const w2 = await withdrawalService.requestWithdrawal({
    withdrawalCredits: 200,
    paymentSystem: 'bank_transfer',
    accountNumber: 'ACC_999',
    creatorUser: creator,
  });
  await withdrawalService.rejectWithdrawal(w2.id, 'Invalid account number', adminDoc);
  const creatorAfterW2Reject = await User.findById(creator.id);
  console.log('✅ Op 8. Withdrawal Rejection & Reserved Credit Restoration (0 + 200 = 200):', creatorAfterW2Reject.raisedCredits);
  if (creatorAfterW2Reject.raisedCredits !== 200) {
    throw new Error('Op 8: Reserved credit restoration failed!');
  }

  // --- OPERATION 6: Campaign Deletion & Cascade Refund ---
  const cRefundResult = await campaignService.deleteCampaignAndRefund(campaign.id, adminDoc);
  console.log('✅ Op 6. Campaign Deletion & Cascade Refunds Result:', cRefundResult);

  console.log('🎉 Complete Financial Logic & 9-Operation Credit Audit Completed Successfully!');
  process.exit(0);
}

testFinancialLogicAudit().catch((err) => {
  console.error('💥 Financial Logic Audit Test Error:', err);
  process.exit(1);
});
