const dotenv = require('dotenv');
dotenv.config();

const connectDB = require('../config/db');
const WithdrawalService = require('../services/withdrawalService');
const authService = require('../services/authService');
const User = require('../models/User');
const Withdrawal = require('../models/Withdrawal');

async function testWithdrawalApis() {
  console.log('🧪 Starting Creator Withdrawal APIs Test...');
  await connectDB();

  // Clean test user & data
  await User.deleteMany({ email: { $in: ['with_creator@example.com', 'with_admin@example.com'] } });
  await Withdrawal.deleteMany({ creatorEmail: 'with_creator@example.com' });

  // 1. Register Creator with 1000 raisedCredits & Admin
  const { user: creator } = await authService.registerUser({
    name: 'Withdrawal Creator',
    email: 'with_creator@example.com',
    password: 'Password123!',
    role: 'creator',
  });

  // Give Creator 1000 raised credits
  await User.findByIdAndUpdate(creator.id, { raisedCredits: 1000 });

  const adminDoc = await User.create({
    name: 'Withdrawal Admin',
    email: 'with_admin@example.com',
    passwordHash: 'Password123!',
    role: 'admin',
  });

  // 2. Test Minimum Threshold Enforcment (< 200 credits)
  let minThresholdErr = null;
  try {
    await WithdrawalService.requestWithdrawal({
      withdrawalCredits: 150,
      paymentSystem: 'bank_transfer',
      accountNumber: 'ACC_12345',
      creatorUser: creator,
    });
  } catch (err) {
    minThresholdErr = err;
  }
  console.log('✅ Sub-200 Credits Threshold Rejected:', minThresholdErr ? minThresholdErr.message : 'FAILED');

  // 3. Creator submits Withdrawal 1 (200 credits = $10 USD) with attempted price forgery
  const withdrawal1 = await WithdrawalService.requestWithdrawal({
    withdrawal_credit: 200,
    withdrawal_amount: 0.01, // Forged amount
    payment_system: 'bkash',
    account_number: '01700000000',
    creatorUser: creator,
  });

  console.log('✅ Withdrawal 1 Created:', {
    id: withdrawal1.id,
    credits: withdrawal1.withdrawalCredits,
    calculatedAmountUSD: withdrawal1.withdrawalAmount, // Must be 10 (200 / 20)
    status: withdrawal1.status, // Must be 'pending'
  });

  if (withdrawal1.withdrawalAmount !== 10 || withdrawal1.status !== 'pending') {
    throw new Error('Server-side payout calculation or status failed!');
  }

  // Verify Creator raised credits were reserved (1000 - 200 = 800)
  const creatorAfterW1 = await User.findById(creator.id);
  console.log('✅ Creator Raised Credits Balance After W1 Reservation:', creatorAfterW1.raisedCredits);
  if (creatorAfterW1.raisedCredits !== 800) {
    throw new Error('Raised credits reservation failed!');
  }

  // 4. Test Insufficient Balance Protection (Attempt 900 credits when only 800 available)
  let balanceErr = null;
  try {
    await WithdrawalService.requestWithdrawal({
      withdrawalCredits: 900,
      paymentSystem: 'bank_transfer',
      accountNumber: 'ACC_12345',
      creatorUser: creator,
    });
  } catch (err) {
    balanceErr = err;
  }
  console.log('✅ Over-Balance Request Blocked:', balanceErr ? balanceErr.message : 'FAILED');

  // 5. Admin Approves Withdrawal 1
  const approvedW1 = await WithdrawalService.approveWithdrawal(withdrawal1.id, adminDoc);
  console.log('✅ Admin Approved W1 Status:', approvedW1.status);

  // Test Double Approval Blocked
  let doubleApproveErr = null;
  try {
    await WithdrawalService.approveWithdrawal(withdrawal1.id, adminDoc);
  } catch (err) {
    doubleApproveErr = err;
  }
  console.log('✅ Double Approval Blocked:', doubleApproveErr ? doubleApproveErr.message : 'FAILED');

  // 6. Creator submits Withdrawal 2 (300 credits = $15 USD) -> balance becomes 500 (800 - 300)
  const withdrawal2 = await WithdrawalService.requestWithdrawal({
    withdrawalCredits: 300,
    paymentSystem: 'nagad',
    accountNumber: '01800000000',
    creatorUser: creator,
  });

  const creatorAfterW2 = await User.findById(creator.id);
  console.log('✅ Creator Raised Credits After W2 Reservation:', creatorAfterW2.raisedCredits); // Must be 500

  // 7. Admin Rejects Withdrawal 2 -> releases 300 credits back to Creator (500 + 300 = 800)
  const rejectedW2 = await WithdrawalService.rejectWithdrawal(withdrawal2.id, 'Invalid account details', adminDoc);
  console.log('✅ Admin Rejected W2 Status:', rejectedW2.status);

  const creatorAfterRefund = await User.findById(creator.id);
  console.log('✅ Creator Raised Credits After Rejection Refund:', creatorAfterRefund.raisedCredits); // Must be 800
  if (creatorAfterRefund.raisedCredits !== 800) {
    throw new Error('Rejection failed to release reserved credits back to Creator!');
  }

  console.log('🎉 Creator Withdrawal APIs & Payout Verification Completed Successfully!');
  process.exit(0);
}

testWithdrawalApis().catch((err) => {
  console.error('💥 Withdrawal APIs Test Error:', err);
  process.exit(1);
});
