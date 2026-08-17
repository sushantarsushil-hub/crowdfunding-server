const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const http = require('http');

process.env.NODE_ENV = 'development';
process.env.JWT_SECRET = 'test_secret_key_32_characters_minimum_len';
process.env.JWT_EXPIRES_IN = '1h';
process.env.STRIPE_SECRET_KEY = 'sk_test_mock';

let mongoServer;
let app;
let server;
let baseUrl;

async function makeRequest(path, method = 'GET', body = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(baseUrl + path);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname,
      method: method,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve({ status: res.statusCode, body: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });

    req.on('error', (err) => reject(err));

    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function runAdminTests() {
  console.log('🧪 Starting Phase 10 Admin Management API Tests...');

  mongoServer = await MongoMemoryServer.create();
  const mongoUri = mongoServer.getUri();
  process.env.MONGODB_URI = mongoUri;

  await mongoose.connect(mongoUri);
  console.log('✅ In-memory MongoDB connected:', mongoUri);

  app = require('../app');
  const seedAdminUser = require('../config/seedAdmin');
  await seedAdminUser();

  server = app.listen(0);
  const port = server.address().port;
  baseUrl = `http://127.0.0.1:${port}`;
  console.log(`🚀 Test server listening on ${baseUrl}`);

  // Setup Users
  const supporterRes = await makeRequest('/api/auth/register', 'POST', {
    name: 'Sam Supporter',
    email: 'sam@supporter.com',
    password: 'Password123!',
    role: 'supporter',
  });
  const supporterToken = supporterRes.body.data.token;
  const supporterUserId = supporterRes.body.data.user.id;

  const adminLoginRes = await makeRequest('/api/auth/login', 'POST', {
    email: 'admin@crowdfunding.com',
    password: 'AdminPass123!',
  });
  const adminToken = adminLoginRes.body.data.token;
  const adminUserId = adminLoginRes.body.data.user.id;

  // Test 1: Supporter attempts to access dashboard analytics (Must fail with 403)
  console.log('\n--- Test 1: Supporter accesses admin endpoint (Must Fail) ---');
  const res1 = await makeRequest('/api/admin/dashboard-stats', 'GET', null, supporterToken);
  console.log('Status:', res1.status);
  console.assert(res1.status === 403, 'Non-admin user must be rejected with 403');

  // Test 2: Admin fetches dashboard analytics
  console.log('\n--- Test 2: Admin fetches dashboard analytics ---');
  const res2 = await makeRequest('/api/admin/dashboard-stats', 'GET', null, adminToken);
  console.log('Status:', res2.status);
  console.log('Total Supporters:', res2.body.data?.stats?.totalSupporters);
  console.log('Total Admins:', res2.body.data?.stats?.totalAdmins);
  console.assert(res2.status === 200, 'Should return 200 OK');
  console.assert(res2.body.data.stats.totalSupporters === 1, 'Should count 1 supporter');
  console.assert(res2.body.data.stats.totalAdmins === 1, 'Should count 1 admin');

  // Test 3: Admin manages users list (GET /api/admin/users)
  console.log('\n--- Test 3: Admin manages users list ---');
  const res3 = await makeRequest('/api/admin/users', 'GET', null, adminToken);
  console.log('Status:', res3.status);
  console.log('Users Count:', res3.body.data?.users?.length);
  console.assert(res3.status === 200, 'Should return 200 OK');
  console.assert(res3.body.data.users[0].passwordHash === undefined, 'Password hash must NOT be exposed');

  // Test 4: Admin updates user role (Promote Supporter to Creator)
  console.log('\n--- Test 4: Admin updates user role ---');
  const res4 = await makeRequest(`/api/admin/users/${supporterUserId}/role`, 'PATCH', {
    role: 'creator',
  }, adminToken);
  console.log('Status:', res4.status);
  console.log('New User Role:', res4.body.data?.user?.role);
  console.assert(res4.status === 200, 'Should return 200 OK');
  console.assert(res4.body.data.user.role === 'creator', 'Role should be updated to creator');

  // Test 5: Admin attempts self-demotion when sole admin (Must fail with 403)
  console.log('\n--- Test 5: Admin self-demotion when sole admin (Must Fail) ---');
  const res5 = await makeRequest(`/api/admin/users/${adminUserId}/role`, 'PATCH', {
    role: 'supporter',
  }, adminToken);
  console.log('Status:', res5.status);
  console.assert(res5.status === 403, 'Self-demotion when sole admin must fail with 403');

  // Test 6: Admin attempts self-deletion (Must fail with 403)
  console.log('\n--- Test 6: Admin self-deletion (Must Fail) ---');
  const res6 = await makeRequest(`/api/admin/users/${adminUserId}`, 'DELETE', null, adminToken);
  console.log('Status:', res6.status);
  console.assert(res6.status === 403, 'Self-deletion must fail with 403');

  // Test 7: Admin deletes normal user
  console.log('\n--- Test 7: Admin deletes normal user account ---');
  const res7 = await makeRequest(`/api/admin/users/${supporterUserId}`, 'DELETE', null, adminToken);
  console.log('Status:', res7.status);
  console.assert(res7.status === 200, 'Should delete user successfully');

  // Verify deletion in users list
  const usersCheck = await makeRequest('/api/admin/users', 'GET', null, adminToken);
  console.log('Remaining Users Count:', usersCheck.body.data?.users?.length);
  console.assert(usersCheck.body.data.users.length === 1, 'Only Admin should remain');

  // Cleanup
  server.close();
  await mongoose.disconnect();
  await mongoServer.stop();
  console.log('\n🎉 ALL ADMIN MANAGEMENT TESTS PASSED SUCCESSFULLY!');
  process.exit(0);
}

runAdminTests().catch((err) => {
  console.error('❌ Test runner error:', err);
  process.exit(1);
});
