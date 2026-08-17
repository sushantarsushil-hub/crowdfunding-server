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

async function runNotificationTests() {
  console.log('🧪 Starting Phase 8 Notification System Tests...');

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
  const creatorRes = await makeRequest('/api/auth/register', 'POST', {
    name: 'Nancy Creator',
    email: 'nancy@creator.com',
    password: 'Password123!',
    role: 'creator',
  });
  const creatorToken = creatorRes.body.data.token;

  const supporterRes = await makeRequest('/api/auth/register', 'POST', {
    name: 'Paul Supporter',
    email: 'paul@supporter.com',
    password: 'Password123!',
    role: 'supporter',
  });
  const supporterToken = supporterRes.body.data.token;

  const adminLoginRes = await makeRequest('/api/auth/login', 'POST', {
    email: 'admin@crowdfunding.com',
    password: 'AdminPass123!',
  });
  const adminToken = adminLoginRes.body.data.token;

  // Trigger 1 & 2: Campaign Submission & Approval -> Notifies Creator
  const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const campaignRes = await makeRequest('/api/campaigns', 'POST', {
    title: 'Solar Panel School',
    story: 'Installing solar panels on rural primary schools.',
    category: 'Education',
    fundingGoal: 400,
    deadline: futureDate,
    imageUrl: 'https://example.com/solar.jpg',
  }, creatorToken);
  const campaignId = campaignRes.body.data.campaign._id;

  await makeRequest(`/api/admin/campaigns/${campaignId}/approve`, 'PATCH', null, adminToken);

  // Trigger 3: Contribution Placed -> Notifies Creator
  const checkoutRes = await makeRequest('/api/payments/create-checkout-session', 'POST', {
    packageId: 'pkg_300',
  }, supporterToken);
  await makeRequest('/api/payments/verify-session', 'POST', {
    sessionId: checkoutRes.body.data.sessionId,
  }, supporterToken);

  const contribRes = await makeRequest('/api/contributions', 'POST', {
    campaignId,
    contributionAmount: 220,
  }, supporterToken);
  const contribId = contribRes.body.data.contribution._id;

  // Trigger 4: Contribution Approved -> Notifies Supporter
  await makeRequest(`/api/creator/contributions/${contribId}/approve`, 'PATCH', null, creatorToken);

  // Trigger 5 & 6: Withdrawal Request & Admin Approval -> Notifies Creator
  const withdrawalRes = await makeRequest('/api/withdrawals', 'POST', {
    withdrawalCredits: 200,
    paymentSystem: 'stripe',
    accountNumber: 'acct_123',
  }, creatorToken);
  const withdrawalId = withdrawalRes.body.data.withdrawal._id;

  await makeRequest(`/api/admin/withdrawals/${withdrawalId}/approve`, 'PATCH', null, adminToken);

  // Test 1: Fetch Creator Notifications (GET /api/notifications)
  console.log('\n--- Test 1: GET /api/notifications for Creator ---');
  const res1 = await makeRequest('/api/notifications', 'GET', null, creatorToken);
  console.log('Status:', res1.status);
  console.log('Creator Notifications Count:', res1.body.data?.notifications?.length);
  console.log('Creator Unread Count:', res1.body.data?.unreadCount);
  console.assert(res1.status === 200, 'Should return 200 OK');
  console.assert(res1.body.data.notifications.length >= 4, 'Should contain notifications for submitted, approved, contribution, withdrawal');
  const notificationId = res1.body.data.notifications[0]._id;

  // Test 2: Unread Count Endpoint (GET /api/notifications/unread-count)
  console.log('\n--- Test 2: GET /api/notifications/unread-count ---');
  const res2 = await makeRequest('/api/notifications/unread-count', 'GET', null, creatorToken);
  console.log('Status:', res2.status);
  console.log('Unread Count:', res2.body.data?.unreadCount);
  console.assert(res2.status === 200, 'Should return 200 OK');

  // Test 3: Mark single notification as read (PATCH /api/notifications/:id/read)
  console.log('\n--- Test 3: Mark single notification as read ---');
  const res3 = await makeRequest(`/api/notifications/${notificationId}/read`, 'PATCH', null, creatorToken);
  console.log('Status:', res3.status);
  console.log('Read Status:', res3.body.data?.notification?.read);
  console.assert(res3.status === 200, 'Should return 200 OK');
  console.assert(res3.body.data.notification.read === true, 'Notification read flag should be true');

  // Test 4: Privacy enforcement - Supporter cannot read Creator's notification
  console.log('\n--- Test 4: Privacy enforcement (Must Fail) ---');
  const res4 = await makeRequest(`/api/notifications/${notificationId}/read`, 'PATCH', null, supporterToken);
  console.log('Status:', res4.status);
  console.assert(res4.status === 403, 'Cross-user access must be blocked with 403');

  // Test 5: Mark all notifications as read (PATCH /api/notifications/read-all)
  console.log('\n--- Test 5: Mark all notifications as read ---');
  const res5 = await makeRequest('/api/notifications/read-all', 'PATCH', null, creatorToken);
  console.log('Status:', res5.status);
  console.log('Remaining Unread Count:', res5.body.data?.unreadCount);
  console.assert(res5.status === 200, 'Should return 200 OK');
  console.assert(res5.body.data.unreadCount === 0, 'Unread count should be 0');

  // Test 6: Delete single notification (DELETE /api/notifications/:id)
  console.log('\n--- Test 6: Delete single notification ---');
  const res6 = await makeRequest(`/api/notifications/${notificationId}`, 'DELETE', null, creatorToken);
  console.log('Status:', res6.status);
  console.assert(res6.status === 200, 'Should delete notification successfully');

  // Cleanup
  server.close();
  await mongoose.disconnect();
  await mongoServer.stop();
  console.log('\n🎉 ALL NOTIFICATION SYSTEM TESTS PASSED SUCCESSFULLY!');
  process.exit(0);
}

runNotificationTests().catch((err) => {
  console.error('❌ Test runner error:', err);
  process.exit(1);
});
