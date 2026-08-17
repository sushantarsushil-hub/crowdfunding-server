const dotenv = require('dotenv');
dotenv.config();

const connectDB = require('../config/db');
const StripeService = require('../services/stripeService');
const WithdrawalService = require('../services/withdrawalService');
const authService = require('../services/authService');
const User = require('../models/User');
const Payment = require('../models/Payment');
const Withdrawal = require('../models/Withdrawal');

async function testHistoryApis() {
  console.log('🧪 Starting Financial History APIs Test...');
  await connectDB();

  // Clean test users & data
  await User.deleteMany({ email: { $in: ['hist_sup@example.com', 'hist_cre@example.com', 'hist_adm@example.com'] } });

  // 1. Create Supporter, Creator, Admin
  const { user: supporter } = await authService.registerUser({
    name: 'History Supporter',
    email: 'hist_sup@example.com',
    password: 'Password123!',
    role: 'supporter',
  });

  const { user: creator } = await authService.registerUser({
    name: 'History Creator',
    email: 'hist_cre@example.com',
    password: 'Password123!',
    role: 'creator',
  });

  await User.findByIdAndUpdate(creator.id, { raisedCredits: 1000 });

  const adminDoc = await User.create({
    name: 'History Admin',
    email: 'hist_adm@example.com',
    passwordHash: 'Password123!',
    role: 'admin',
  });

  // 2. Perform a Payment for Supporter
  const sessionResult = await StripeService.createCheckoutSession('credits_300', supporter);
  await StripeService.verifyAndFulfillSession(sessionResult.sessionId, supporter);

  // 3. Perform a Withdrawal for Creator
  await WithdrawalService.requestWithdrawal({
    withdrawalCredits: 200,
    paymentSystem: 'bkash',
    accountNumber: '01700000000',
    creatorUser: creator,
  });

  // 4. Test Supporter Payment History Query (Payment model query)
  const supporterPayments = await Payment.find({ userId: supporter.id }).sort({ createdAt: -1 });
  console.log('✅ Supporter Payment History Result:', {
    count: supporterPayments.length,
    amount: supporterPayments[0].amount,
    credits: supporterPayments[0].credits,
    status: supporterPayments[0].status,
    provider: supporterPayments[0].paymentProvider,
    sessionId: supporterPayments[0].stripeSessionId,
    date: supporterPayments[0].createdAt,
  });

  if (supporterPayments.length === 0 || supporterPayments[0].credits !== 300) {
    throw new Error('Supporter payment history failed!');
  }

  // 5. Test Creator Withdrawal History Query
  const creatorWithdrawals = await WithdrawalService.getCreatorWithdrawals(creator.id, { page: 1, limit: 10 });
  console.log('✅ Creator Withdrawal History Result:', {
    count: creatorWithdrawals.withdrawals.length,
    withdrawalCredits: creatorWithdrawals.withdrawals[0].withdrawalCredits,
    withdrawalAmount: creatorWithdrawals.withdrawals[0].withdrawalAmount,
    status: creatorWithdrawals.withdrawals[0].status,
    paymentSystem: creatorWithdrawals.withdrawals[0].paymentSystem,
    date: creatorWithdrawals.withdrawals[0].createdAt,
  });

  if (creatorWithdrawals.withdrawals.length === 0 || creatorWithdrawals.withdrawals[0].withdrawalCredits !== 200) {
    throw new Error('Creator withdrawal history failed!');
  }

  // 6. Test Admin Platform-Wide Payments Query
  const adminPayments = await Payment.find({}).sort({ createdAt: -1 });
  console.log('✅ Admin Platform-Wide Payments Count:', adminPayments.length);
  if (adminPayments.length === 0) {
    throw new Error('Admin platform-wide payments query failed!');
  }

  // 7. Test Admin Platform-Wide Withdrawals Query
  const adminWithdrawals = await WithdrawalService.getPendingWithdrawals({ page: 1, limit: 10 });
  console.log('✅ Admin Platform-Wide Pending Withdrawals Count:', adminWithdrawals.withdrawals.length);
  if (adminWithdrawals.withdrawals.length === 0) {
    throw new Error('Admin platform-wide withdrawals query failed!');
  }

  console.log('🎉 Financial History APIs & Pagination Verification Completed Successfully!');
  process.exit(0);
}

testHistoryApis().catch((err) => {
  console.error('💥 History APIs Test Error:', err);
  process.exit(1);
});
