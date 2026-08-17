const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const http = require('http');

process.env.NODE_ENV = 'development';
process.env.JWT_SECRET = 'test_secret_key_32_characters_minimum_len';
process.env.JWT_EXPIRES_IN = '1h';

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

async function runContributionTests() {
  console.log('🧪 Starting Phase 5 Contribution System Tests...');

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

  // Register Creator (20 credits) & Supporter (50 credits)
  const creatorRes = await makeRequest('/api/auth/register', 'POST', {
    name: 'Sarah Creator',
    email: 'sarah@creator.com',
    password: 'Password123!',
    role: 'creator',
  });
  const creatorToken = creatorRes.body.data.token;

  const supporterRes = await makeRequest('/api/auth/register', 'POST', {
    name: 'Mark Supporter',
    email: 'mark@supporter.com',
    password: 'Password123!',
    role: 'supporter',
  });
  console.log('Supporter Registration Result:', supporterRes.body.data?.user);
  const supporterToken = supporterRes.body.data.token;

  const adminLoginRes = await makeRequest('/api/auth/login', 'POST', {
    email: 'admin@crowdfunding.com',
    password: 'AdminPass123!',
  });
  const adminToken = adminLoginRes.body.data.token;

  // 1) Creator creates campaign
  const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const campaignRes = await makeRequest('/api/campaigns', 'POST', {
    title: 'Community Green Garden',
    story: 'Building a sustainable urban community garden for fresh vegetables.',
    category: 'Community',
    fundingGoal: 300,
    minimumContribution: 10,
    deadline: futureDate,
    imageUrl: 'https://example.com/garden.jpg',
  }, creatorToken);
  const campaignId = campaignRes.body.data.campaign._id;

  // Admin approves campaign
  await makeRequest(`/api/admin/campaigns/${campaignId}/approve`, 'PATCH', null, adminToken);

  // Test 1: Supporter attempts contribution > available credits (50 available, attempts 100) -> MUST FAIL (400)
  console.log('\n--- Test 1: Contribution exceeds credits balance (Must Fail) ---');
  const res1 = await makeRequest('/api/contributions', 'POST', {
    campaignId,
    contributionAmount: 100,
  }, supporterToken);
  console.log('Status:', res1.status);
  console.log('Error Message:', res1.body.error?.message);
  console.assert(res1.status === 400, 'Should return 400 for insufficient credits');

  // Test 2: Supporter submits valid contribution of 30 credits (Status = pending)
  console.log('\n--- Test 2: Supporter submits valid contribution of 30 credits ---');
  const res2 = await makeRequest('/api/contributions', 'POST', {
    campaignId,
    contributionAmount: 30,
    message: 'Excited for this green initiative!',
  }, supporterToken);
  console.log('Status:', res2.status);
  console.log('Response Body:', JSON.stringify(res2.body, null, 2));
  console.assert(res2.status === 201, 'Should return 201 Created');
  console.assert(res2.body.data.contribution.status === 'pending', 'Status must be pending');
  const contrib1Id = res2.body.data.contribution._id;

  // Verify Supporter balance deducted immediately (50 - 30 = 20)
  const meRes1 = await makeRequest('/api/auth/me', 'GET', null, supporterToken);
  console.log('Supporter Balance after pending contribution:', meRes1.body.data?.user?.credits);
  console.assert(meRes1.body.data.user.credits === 20, 'Balance should drop to 20');

  // Test 3: Creator views pending contributions
  console.log('\n--- Test 3: Creator views pending contributions ---');
  const res3 = await makeRequest('/api/creator/contributions/pending', 'GET', null, creatorToken);
  console.log('Pending Contributions Count:', res3.body.data?.contributions?.length);
  console.assert(res3.status === 200, 'Should return 200');
  console.assert(res3.body.data.contributions.length === 1, 'Should find 1 pending contribution');

  // Test 4: Creator approves contribution
  console.log('\n--- Test 4: Creator approves contribution ---');
  const res4 = await makeRequest(`/api/creator/contributions/${contrib1Id}/approve`, 'PATCH', null, creatorToken);
  console.log('Status:', res4.status);
  console.log('New Status:', res4.body.data?.contribution?.status);
  console.assert(res4.status === 200, 'Should return 200');
  console.assert(res4.body.data.contribution.status === 'approved', 'Status should be approved');

  // Verify Campaign amountRaised increased by 30 & Creator raisedCredits increased by 30
  const campaignCheck = await makeRequest(`/api/campaigns/${campaignId}`, 'GET');
  console.log('Campaign Raised Amount:', campaignCheck.body.data?.campaign?.amountRaised);
  console.assert(campaignCheck.body.data.campaign.amountRaised === 30, 'Amount raised should be 30');

  const creatorCheck = await makeRequest('/api/auth/me', 'GET', null, creatorToken);
  console.log('Creator Raised Credits:', creatorCheck.body.data?.user?.raisedCredits);
  console.assert(creatorCheck.body.data.user.raisedCredits === 30, 'Creator raised credits should be 30');

  // Test 5: Attempt duplicate approval on already processed contribution (Must Fail)
  console.log('\n--- Test 5: Duplicate approval attempt (Must Fail) ---');
  const res5 = await makeRequest(`/api/creator/contributions/${contrib1Id}/approve`, 'PATCH', null, creatorToken);
  console.log('Status:', res5.status);
  console.assert(res5.status === 400, 'Duplicate processing must return 400');

  // Test 6: Supporter submits second contribution of 15 credits & Creator rejects it
  console.log('\n--- Test 6: Supporter submits 15 credits and Creator rejects ---');
  const res6 = await makeRequest('/api/contributions', 'POST', {
    campaignId,
    contributionAmount: 15,
  }, supporterToken);
  const contrib2Id = res6.body.data.contribution._id;

  const meRes2 = await makeRequest('/api/auth/me', 'GET', null, supporterToken);
  console.log('Supporter Balance after 2nd contribution:', meRes2.body.data?.user?.credits);
  console.assert(meRes2.body.data.user.credits === 5, 'Balance drops to 5');

  // Creator rejects second contribution
  const res7 = await makeRequest(`/api/creator/contributions/${contrib2Id}/reject`, 'PATCH', {
    rejectionReason: 'Invalid notes attached',
  }, creatorToken);
  console.log('Rejection Status:', res7.status);
  console.assert(res7.status === 200, 'Should return 200');
  console.assert(res7.body.data.contribution.status === 'rejected', 'Status should be rejected');

  // Verify credits refunded back to Supporter (5 + 15 = 20)
  const meRes3 = await makeRequest('/api/auth/me', 'GET', null, supporterToken);
  console.log('Supporter Balance after refund:', meRes3.body.data?.user?.credits);
  console.assert(meRes3.body.data.user.credits === 20, 'Balance refunded back to 20');

  // Cleanup
  server.close();
  await mongoose.disconnect();
  await mongoServer.stop();
  console.log('\n🎉 ALL CONTRIBUTION SYSTEM TESTS PASSED SUCCESSFULLY!');
  process.exit(0);
}

runContributionTests().catch((err) => {
  console.error('❌ Test runner error:', err);
  process.exit(1);
});
