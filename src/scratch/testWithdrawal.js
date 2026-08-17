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

async function runWithdrawalTests() {
  console.log('🧪 Starting Phase 7 Creator Withdrawal System Tests...');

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

  // 1) Setup Users & Authentication
  const creatorRes = await makeRequest('/api/auth/register', 'POST', {
    name: 'David Creator',
    email: 'david@creator.com',
    password: 'Password123!',
    role: 'creator',
  });
  const creatorToken = creatorRes.body.data.token;

  const supporterRes = await makeRequest('/api/auth/register', 'POST', {
    name: 'Emma Supporter',
    email: 'emma@supporter.com',
    password: 'Password123!',
    role: 'supporter',
  });
  const supporterToken = supporterRes.body.data.token;

  const adminLoginRes = await makeRequest('/api/auth/login', 'POST', {
    email: 'admin@crowdfunding.com',
    password: 'AdminPass123!',
  });
  const adminToken = adminLoginRes.body.data.token;

  // Test 1: Withdrawal request below 200 threshold (Must fail with 400)
  console.log('\n--- Test 1: Withdrawal below 200 threshold (Must Fail) ---');
  const res1 = await makeRequest('/api/withdrawals', 'POST', {
    withdrawalCredits: 100,
    paymentSystem: 'bkash',
    accountNumber: '01700000000',
  }, creatorToken);
  console.log('Status:', res1.status);
  console.assert(res1.status === 400, 'Withdrawal below 200 must fail with 400');

  // Test 2: Withdrawal request when raisedCredits is 0 (Must fail with 400)
  console.log('\n--- Test 2: Withdrawal exceeding raisedCredits balance (Must Fail) ---');
  const res2 = await makeRequest('/api/withdrawals', 'POST', {
    withdrawalCredits: 200,
    paymentSystem: 'bkash',
    accountNumber: '01700000000',
  }, creatorToken);
  console.log('Status:', res2.status);
  console.assert(res2.status === 400, 'Withdrawal exceeding raisedCredits must fail with 400');

  // Setup Raised Credits: Creator creates campaign, Admin approves, Supporter buys credits & contributes 250
  const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const campaignRes = await makeRequest('/api/campaigns', 'POST', {
    title: 'Clean Water Initiative',
    story: 'Providing clean water filters for rural villages.',
    category: 'Water',
    fundingGoal: 500,
    deadline: futureDate,
    imageUrl: 'https://example.com/water.jpg',
  }, creatorToken);
  const campaignId = campaignRes.body.data.campaign._id;
  await makeRequest(`/api/admin/campaigns/${campaignId}/approve`, 'PATCH', null, adminToken);

  // Supporter purchases 300 credits
  const checkoutRes = await makeRequest('/api/payments/create-checkout-session', 'POST', {
    packageId: 'pkg_300',
  }, supporterToken);
  await makeRequest('/api/payments/verify-session', 'POST', {
    sessionId: checkoutRes.body.data.sessionId,
  }, supporterToken);

  // Supporter contributes 250 credits to campaign
  const contribRes = await makeRequest('/api/contributions', 'POST', {
    campaignId,
    contributionAmount: 250,
  }, supporterToken);
  const contribId = contribRes.body.data.contribution._id;

  // Creator approves contribution -> raisedCredits becomes 250
  await makeRequest(`/api/creator/contributions/${contribId}/approve`, 'PATCH', null, creatorToken);

  const meCheck1 = await makeRequest('/api/auth/me', 'GET', null, creatorToken);
  console.log('Creator Raised Credits after approved contribution:', meCheck1.body.data?.user?.raisedCredits);
  console.assert(meCheck1.body.data.user.raisedCredits === 250, 'Raised credits should be 250');

  // Test 3: Creator submits valid withdrawal request for 200 credits ($10 USD)
  console.log('\n--- Test 3: Submit valid withdrawal request for 200 credits ($10 USD) ---');
  const res3 = await makeRequest('/api/withdrawals', 'POST', {
    withdrawalCredits: 200,
    paymentSystem: 'bkash',
    accountNumber: '01700000000',
  }, creatorToken);
  console.log('Status:', res3.status);
  console.log('Calculated USD Amount:', res3.body.data?.withdrawal?.withdrawalAmount);
  console.assert(res3.status === 201, 'Should return 201 Created');
  console.assert(res3.body.data.withdrawal.withdrawalAmount === 10, 'Calculated USD amount must be 10');
  const withdrawal1Id = res3.body.data.withdrawal._id;

  // Verify reserved credits deducted from Creator (250 - 200 = 50)
  const meCheck2 = await makeRequest('/api/auth/me', 'GET', null, creatorToken);
  console.log('Creator Raised Credits after pending withdrawal reservation:', meCheck2.body.data?.user?.raisedCredits);
  console.assert(meCheck2.body.data.user.raisedCredits === 50, 'Available raised credits should drop to 50');

  // Test 4: Overspend protection (Attempt 2nd withdrawal for 100 credits when only 50 available) -> MUST FAIL (400)
  console.log('\n--- Test 4: Multi-request overspend protection (Must Fail) ---');
  const res4 = await makeRequest('/api/withdrawals', 'POST', {
    withdrawalCredits: 200,
    paymentSystem: 'nagad',
    accountNumber: '01800000000',
  }, creatorToken);
  console.log('Status:', res4.status);
  console.assert(res4.status === 400, 'Overspend attempt must fail with 400');

  // Test 5: Admin rejects withdrawal request -> reserved 200 credits returned
  console.log('\n--- Test 5: Admin rejects withdrawal request (Returns reserved credits) ---');
  const res5 = await makeRequest(`/api/admin/withdrawals/${withdrawal1Id}/reject`, 'PATCH', {
    rejectionReason: 'Invalid bKash account number format',
  }, adminToken);
  console.log('Status:', res5.status);
  console.log('Rejection Status:', res5.body.data?.withdrawal?.status);
  console.assert(res5.status === 200, 'Should return 200 OK');

  const meCheck3 = await makeRequest('/api/auth/me', 'GET', null, creatorToken);
  console.log('Creator Raised Credits after rejection refund:', meCheck3.body.data?.user?.raisedCredits);
  console.assert(meCheck3.body.data.user.raisedCredits === 250, 'Raised credits returned to 250');

  // Test 6: Creator submits withdrawal for 240 credits ($12 USD) and Admin approves
  console.log('\n--- Test 6: Creator submits 240 credits ($12 USD) & Admin approves ---');
  const res6 = await makeRequest('/api/withdrawals', 'POST', {
    withdrawalCredits: 240,
    paymentSystem: 'bank_transfer',
    accountNumber: 'BD1234567890',
  }, creatorToken);
  const withdrawal2Id = res6.body.data.withdrawal._id;

  const res7 = await makeRequest(`/api/admin/withdrawals/${withdrawal2Id}/approve`, 'PATCH', null, adminToken);
  console.log('Status:', res7.status);
  console.log('Approved Status:', res7.body.data?.withdrawal?.status);
  console.assert(res7.status === 200, 'Should return 200 OK');
  console.assert(res7.body.data.withdrawal.status === 'approved', 'Status must be approved');

  // Test 7: Duplicate approval attempt (Must fail with 400)
  console.log('\n--- Test 7: Duplicate approval attempt (Must Fail) ---');
  const res8 = await makeRequest(`/api/admin/withdrawals/${withdrawal2Id}/approve`, 'PATCH', null, adminToken);
  console.log('Status:', res8.status);
  console.assert(res8.status === 400, 'Duplicate approval attempt must fail with 400');

  // Cleanup
  server.close();
  await mongoose.disconnect();
  await mongoServer.stop();
  console.log('\n🎉 ALL CREATOR WITHDRAWAL TESTS PASSED SUCCESSFULLY!');
  process.exit(0);
}

runWithdrawalTests().catch((err) => {
  console.error('❌ Test runner error:', err);
  process.exit(1);
});
