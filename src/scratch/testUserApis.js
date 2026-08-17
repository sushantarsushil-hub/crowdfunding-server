const dotenv = require('dotenv');
dotenv.config();

const connectDB = require('../config/db');
const userService = require('../services/userService');
const authService = require('../services/authService');
const User = require('../models/User');

async function testUserApis() {
  console.log('🧪 Starting User & Admin APIs Test...');
  await connectDB();

  // Clean test users
  await User.deleteMany({ email: { $in: ['user_test_sup@example.com', 'user_test_adm@example.com'] } });

  // 1. Create Supporter User & Admin User
  const supporterResult = await authService.registerUser({
    name: 'Supporter User',
    email: 'user_test_sup@example.com',
    password: 'Password123!',
    role: 'supporter',
  });

  const adminDoc = await User.create({
    name: 'Admin User',
    email: 'user_test_adm@example.com',
    passwordHash: 'Password123!',
    role: 'admin',
  });

  // 2. Test GET /api/v1/users/me
  const profile = await userService.getUserById(supporterResult.user.id);
  console.log('✅ GET /api/users/me Output:', {
    name: profile.name,
    email: profile.email,
    profile_image: profile.profile_image,
    role: profile.role,
    credits: profile.credits,
    raised_credits: profile.raised_credits,
  });

  if (profile.credits !== 50 || profile.role !== 'supporter') {
    throw new Error('User profile fields do not match expected initial state.');
  }

  // 3. Test PATCH /api/v1/users/me with attempted role & credits tampering
  const updatedProfile = await userService.updateUserProfile(supporterResult.user.id, {
    name: 'Supporter User Updated',
    role: 'admin', // Tampering attempt
    credits: 9999, // Tampering attempt
  });

  console.log('✅ PATCH /api/users/me Security Check:', {
    name: updatedProfile.name,
    role: updatedProfile.role, // Must remain 'supporter'
    credits: updatedProfile.credits, // Must remain 50
  });

  if (updatedProfile.role === 'admin' || updatedProfile.credits === 9999) {
    throw new Error('SECURITY VIOLATION: User was able to alter role or credits via profile update!');
  }

  // 4. Test Admin Role Update
  const roleUpdateResult = await userService.updateUserRole(adminDoc._id, supporterResult.user.id, 'creator');
  console.log('✅ Admin Role Update Success:', {
    newRole: roleUpdateResult.role,
  });
  if (roleUpdateResult.role !== 'creator') {
    throw new Error('Admin role update failed to update role to creator.');
  }

  // 5. Test Admin User Deletion (Cascade safety)
  const deleteResult = await userService.deleteUser(adminDoc._id, supporterResult.user.id);
  console.log('✅ Admin User Cascade Deletion Success:', deleteResult);

  console.log('🎉 User & Admin APIs Verification Completed Successfully!');
  process.exit(0);
}

testUserApis().catch((err) => {
  console.error('💥 User APIs Test Error:', err);
  process.exit(1);
});
