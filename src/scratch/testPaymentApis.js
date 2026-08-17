const dotenv = require('dotenv');
dotenv.config();

const connectDB = require('../config/db');
const StripeService = require('../services/stripeService');
const authService = require('../services/authService');
const User = require('../models/User');
const Payment = require('../models/Payment');

async function testPaymentApis() {
  console.log('🧪 Starting Stripe Payment & Idempotent Credit Fulfillment Test...');
  await connectDB();

  // Clean test user
  await User.deleteMany({ email: 'stripe_test_sup@example.com' });

  // 1. Create Supporter user (starts with 50 credits)
  const { user } = await authService.registerUser({
    name: 'Stripe Supporter',
    email: 'stripe_test_sup@example.com',
    password: 'Password123!',
    role: 'supporter',
  });

  console.log('✅ Initial Supporter Credits Balance:', user.credits);
  if (user.credits !== 50) {
    throw new Error('Initial credits setup failed.');
  }

  // 2. Create Checkout Session for package 'credits_300'
  const sessionResult = await StripeService.createCheckoutSession('credits_300', user);
  console.log('✅ Checkout Session Created:', {
    sessionId: sessionResult.sessionId,
    url: sessionResult.url,
    package: sessionResult.package,
  });

  // Verify pending Payment record created
  const pendingPayment = await Payment.findOne({ stripeSessionId: sessionResult.sessionId });
  console.log('✅ Pending Payment Persistence:', {
    packageId: pendingPayment.packageId,
    credits: pendingPayment.credits,
    amount: pendingPayment.amount,
    status: pendingPayment.status,
  });

  if (pendingPayment.credits !== 300 || pendingPayment.amount !== 25 || pendingPayment.status !== 'pending') {
    throw new Error('Server-side price package determination failed!');
  }

  // 3. Fulfill Payment Session (First time)
  const completedPayment1 = await StripeService.verifyAndFulfillSession(sessionResult.sessionId, user);
  console.log('✅ Fulfill Session 1 Status:', completedPayment1.status);

  const userAfterPayment = await User.findById(user.id);
  console.log('✅ Supporter Credits After Payment 1 (50 + 300):', userAfterPayment.credits);
  if (userAfterPayment.credits !== 350) {
    throw new Error('Credit addition failed!');
  }

  // 4. Test Idempotency / Duplicate Replay Protection
  console.log('🧪 Testing Replay Attack Protection...');
  const completedPayment2 = await StripeService.verifyAndFulfillSession(sessionResult.sessionId, user);
  console.log('✅ Fulfill Session 2 (Replay) Status:', completedPayment2.status);

  const userAfterReplay = await User.findById(user.id);
  console.log('✅ Supporter Credits After Replay Attempt:', userAfterReplay.credits);
  if (userAfterReplay.credits !== 350) {
    throw new Error('IDEMPOTENCY FAILURE: Credits were double-granted on replay!');
  }

  console.log('🎉 Stripe Payment & Idempotent Credit System Verification Completed Successfully!');
  process.exit(0);
}

testPaymentApis().catch((err) => {
  console.error('💥 Payment APIs Test Error:', err);
  process.exit(1);
});
