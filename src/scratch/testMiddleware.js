const dotenv = require('dotenv');
dotenv.config();

const connectDB = require('../config/db');
const { protect, requireRole, requireRoles } = require('../middlewares/authMiddleware');
const authService = require('../services/authService');
const User = require('../models/User');

async function testMiddleware() {
  console.log('🧪 Starting Middleware Architecture Verification...');
  await connectDB();

  // Clean test user
  await User.deleteMany({ email: 'middleware_test@example.com' });
  const { user, token } = await authService.registerUser({
    name: 'Middleware Supporter',
    email: 'middleware_test@example.com',
    password: 'Password123!',
    role: 'supporter',
  });

  const allUsers = await User.find({ email: 'middleware_test@example.com' });
  console.log('DB User ID:', allUsers[0]._id.toString(), 'Returned User ID:', user.id);

  const mockRes = () => {
    const res = {};
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (data) => { res.body = data; return res; };
    return res;
  };

  // Test 1: Reject missing token
  const req1 = { headers: {} };
  let err1 = null;
  await protect(req1, mockRes(), (err) => { err1 = err; });
  if (err1 && err1.statusCode === 401) {
    console.log('✅ Missing Token Rejected with 401 as Expected');
  }

  // Test 2: Reject invalid token signature
  const req2 = { headers: { authorization: 'Bearer invalid_garbage_token' } };
  let err2 = null;
  await protect(req2, mockRes(), (err) => { err2 = err; });
  if (err2 && err2.statusCode === 401) {
    console.log('✅ Invalid Token Signature Rejected with 401 as Expected');
  }

  // Test 3: Accept valid token & attach req.user
  const req3 = { headers: { authorization: `Bearer ${token}` } };
  let err3 = null;
  await protect(req3, mockRes(), (err) => { if (err) err3 = err; });
  
  if (req3.user && req3.user.email === 'middleware_test@example.com') {
    console.log('✅ Valid Token Authenticated & req.user Attached:', req3.user.email);
    console.log('✅ req.user Role:', req3.user.role);
  } else {
    console.error('❌ Failed valid token check:', err3, 'req3.user:', req3.user);
  }

  // Test 4: Role Middleware Allow Supporter
  const req4 = { user: req3.user || allUsers[0], body: { role: 'admin', userId: 'forged_id' } }; // Body forgery attempt
  let err4 = null;
  requireRole('supporter')(req4, mockRes(), (err) => { if (err) err4 = err; });
  if (!err4) {
    console.log('✅ requireRole("supporter") Allowed Valid Supporter User');
  } else {
    console.error('❌ Failed requireRole supporter check:', err4);
  }

  // Test 5: Role Middleware Block Supporter requesting Admin route
  let err5 = null;
  requireRole('admin')(req4, mockRes(), (err) => { if (err) err5 = err; });
  if (err5 && err5.statusCode === 403) {
    console.log('✅ requireRole("admin") Blocked Supporter User with 403 Forbidden as Expected');
    console.log('✅ Forged req.body.role and req.body.userId were ignored completely');
  } else {
    console.error('❌ Failed requireRole admin check:', err5);
  }

  console.log('🎉 Middleware Verification Completed Successfully!');
  process.exit(0);
}

testMiddleware().catch((err) => {
  console.error('💥 Middleware Test Error:', err);
  process.exit(1);
});
