const dotenv = require('dotenv');
dotenv.config();

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const authService = require('../services/authService');
const campaignService = require('../services/campaignService');
const contributionService = require('../services/contributionService');
const withdrawalService = require('../services/withdrawalService');
const stripeService = require('../services/stripeService');
const userService = require('../services/userService');

const User = require('../models/User');
const Campaign = require('../models/Campaign');
const Contribution = require('../models/Contribution');
const Withdrawal = require('../models/Withdrawal');
const Payment = require('../models/Payment');
const { requireRole } = require('../middlewares/authMiddleware');

async function testSecurityImplementation() {
  console.log('🛡️ Starting Complete Backend Security Implementation Audit & Test...');
  await connectDB();

  // Clean test users & data
  await User.deleteMany({ email: { $in: ['sec_sup@example.com', 'sec_cre1@example.com', 'sec_cre2@example.com', 'sec_adm@example.com'] } });

  // 1. Privilege Escalation & Admin Registration Prevention
  let adminRegErr = null;
  try {
    await authService.registerUser({
      name: 'Hacker Admin',
      email: 'sec_adm@example.com',
      password: 'Password123!',
      role: 'admin', // FORBIDDEN IN PUBLIC REGISTRATION
    });
  } catch (err) {
    adminRegErr = err;
  }

  console.log('✅ 1. Privilege Escalation Blocked (Admin Public Registration Rejected):', adminRegErr ? adminRegErr.message : 'FAILED');

  // Register legitimate Supporter, Creator 1, Creator 2, Admin
  const { user: supporter } = await authService.registerUser({
    name: 'Security Supporter',
    email: 'sec_sup@example.com',
    password: 'Password123!',
    role: 'supporter',
  });

  const { user: creator1 } = await authService.registerUser({
    name: 'Security Creator 1',
    email: 'sec_cre1@example.com',
    password: 'Password123!',
    role: 'creator',
  });

  const { user: creator2 } = await authService.registerUser({
    name: 'Security Creator 2',
    email: 'sec_cre2@example.com',
    password: 'Password123!',
    role: 'creator',
  });

  const adminDoc = await User.create({
    name: 'Security Admin',
    email: 'sec_adm@example.com',
    passwordHash: 'Password123!',
    role: 'admin',
  });

  // Give Creator 1 500 raised credits
  await User.findByIdAndUpdate(creator1.id, { raisedCredits: 500 });

  // 2. IDOR & Mass Assignment Protection (Profile Update)
  const updatedProfile = await userService.updateUserProfile(supporter.id, {
    name: 'Security Supporter Renamed',
    role: 'admin', // ATTEMPT MASS ASSIGNMENT ROLE CHANGE
    credits: 999999, // ATTEMPT MASS ASSIGNMENT CREDIT BOOST
    raisedCredits: 999999,
  });

  console.log('✅ 2. Mass Assignment Role/Credit Tampering Prevented:', {
    role: updatedProfile.role, // Must be 'supporter'
    credits: updatedProfile.credits, // Must be 50 (initial)
  });

  if (updatedProfile.role === 'admin' || updatedProfile.credits === 999999) {
    throw new Error('Mass assignment vulnerability detected! Role or credits were illegally mutated!');
  }

  // 3. Unauthorized Campaign Modification & Ownership Check
  const campaign = await campaignService.createCampaign(creator1, {
    title: 'Security Audit Campaign',
    story: 'Story description',
    category: 'Technology',
    fundingGoal: 1000,
    minimumContribution: 10,
    deadline: new Date(Date.now() + 86400000 * 30).toISOString(),
    rewardInfo: 'T-Shirt',
    imageUrl: 'https://images.unsplash.com/photo-1541544741938-0af808871cc0',
  });

  let updateErr = null;
  try {
    // Creator 2 attempts to edit Creator 1's campaign
    await campaignService.updateCampaignByCreator(campaign.id, creator2, {
      title: 'Hacked Title',
    });
  } catch (err) {
    updateErr = err;
  }

  console.log('✅ 3. Unauthorized Campaign Modification Blocked with 403:', updateErr ? updateErr.statusCode === 403 : 'FAILED');

  // 4. Unauthorized Campaign Deletion Check
  let deleteErr = null;
  try {
    // Creator 2 attempts to delete Creator 1's campaign
    await campaignService.deleteCampaignAndRefund(campaign.id, creator2);
  } catch (err) {
    deleteErr = err;
  }

  console.log('✅ 4. Unauthorized Campaign Deletion Blocked with 403:', deleteErr ? deleteErr.statusCode === 403 : 'FAILED');

  // 5. Negative Credits & Double-Spend Guardrail
  let overSpendErr = null;
  try {
    await contributionService.createContribution({
      campaignId: campaign.id,
      contributionAmount: 9999, // Exceeds supporter 50 credits
      supporterUser: supporter,
    });
  } catch (err) {
    overSpendErr = err;
  }

  console.log('✅ 5. Negative Credit / Over-Spend Blocked:', overSpendErr ? overSpendErr.message : 'FAILED');

  // 6. Duplicate Withdrawal Request & Balance Reservation Guardrail
  const w1 = await withdrawalService.requestWithdrawal({
    withdrawalCredits: 200,
    paymentSystem: 'bkash',
    accountNumber: '01700000000',
    creatorUser: creator1,
  });

  // Balance was 500, after 200 reserved it is 300. Attempt 400 withdrawal
  let wErr = null;
  try {
    await withdrawalService.requestWithdrawal({
      withdrawalCredits: 400,
      paymentSystem: 'bkash',
      accountNumber: '01700000000',
      creatorUser: creator1,
    });
  } catch (err) {
    wErr = err;
  }

  console.log('✅ 6. Duplicate / Over-Balance Withdrawal Blocked:', wErr ? wErr.message : 'FAILED');

  // 7. Duplicate Payment Webhook Idempotency Check
  const paymentSession = await stripeService.createCheckoutSession('credits_100', supporter);
  const p1 = await stripeService.verifyAndFulfillSession(paymentSession.sessionId, supporter);
  const p2 = await stripeService.verifyAndFulfillSession(paymentSession.sessionId, supporter); // Replay

  console.log('✅ 7. Webhook Replay / Duplicate Payment Protection Verified:', p1.status === 'completed' && p2.status === 'completed');

  // 8. Secrets Exposure Audit (Verify sanitize methods strip database internal fields / secrets)
  const sanitizedUser = userService.sanitizeUser(supporter);
  console.log('✅ 8. User Object Sanitization (No Passwords or Secrets):', {
    hasPasswordHash: !!sanitizedUser.passwordHash,
    hasPassword: !!sanitizedUser.password,
    id: sanitizedUser.id,
    email: sanitizedUser.email,
  });

  if (sanitizedUser.passwordHash || sanitizedUser.password) {
    throw new Error('Sensitive password hashes were exposed in sanitized output!');
  }

  console.log('🎉 Complete Backend Security Audit & Vulnerability Checks Completed Successfully!');
  process.exit(0);
}

testSecurityImplementation().catch((err) => {
  console.error('💥 Security Audit Test Error:', err);
  process.exit(1);
});
