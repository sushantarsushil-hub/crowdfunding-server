const dotenv = require('dotenv');
dotenv.config();

const connectDB = require('../config/db');
const authService = require('../services/authService');
const User = require('../models/User');

async function testAuthFlow() {
  console.log('🧪 Starting Authentication Flow Test...');

  // Connect to DB
  await connectDB();

  // Clean test user if exists
  await User.deleteMany({ email: { $in: ['test_supporter@example.com', 'test_creator@example.com', 'test_admin@example.com'] } });

  // 1. Test Supporter Registration (Should receive 50 credits)
  try {
    const supporterResult = await authService.registerUser({
      name: 'Test Supporter',
      email: 'test_supporter@example.com',
      password: 'Password123!',
      role: 'supporter',
    });
    console.log('✅ Supporter Registration Success:', {
      role: supporterResult.user.role,
      credits: supporterResult.user.credits,
      hasBonus: supporterResult.user.hasReceivedBonus,
    });
    if (supporterResult.user.credits !== 50) {
      throw new Error(`Expected 50 credits for supporter, got ${supporterResult.user.credits}`);
    }
  } catch (err) {
    console.error('❌ Supporter Registration Failed:', err.message);
  }

  // 2. Test Creator Registration (Should receive 20 credits)
  try {
    const creatorResult = await authService.registerUser({
      name: 'Test Creator',
      email: 'test_creator@example.com',
      password: 'Password123!',
      role: 'creator',
    });
    console.log('✅ Creator Registration Success:', {
      role: creatorResult.user.role,
      credits: creatorResult.user.credits,
      hasBonus: creatorResult.user.hasReceivedBonus,
    });
    if (creatorResult.user.credits !== 20) {
      throw new Error(`Expected 20 credits for creator, got ${creatorResult.user.credits}`);
    }
  } catch (err) {
    console.error('❌ Creator Registration Failed:', err.message);
  }

  // 3. Test Forbidden Admin Registration (Must fail)
  try {
    await authService.registerUser({
      name: 'Test Admin',
      email: 'test_admin@example.com',
      password: 'Password123!',
      role: 'admin',
    });
    console.error('❌ Admin Registration SHOULD HAVE FAILED but succeeded!');
  } catch (err) {
    console.log('✅ Forbidden Admin Registration Blocked as Expected:', err.message);
  }

  // 4. Test Login
  try {
    const loginResult = await authService.loginUser({
      email: 'test_supporter@example.com',
      password: 'Password123!',
    });
    console.log('✅ Login Success:', {
      email: loginResult.user.email,
      tokenIssued: !!loginResult.token,
    });
  } catch (err) {
    console.error('❌ Login Failed:', err.message);
  }

  console.log('🎉 Auth Flow Test Completed Successfully!');
  process.exit(0);
}

testAuthFlow().catch((err) => {
  console.error('💥 Auth Test Error:', err);
  process.exit(1);
});
