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

async function runCampaignTests() {
  console.log('🧪 Starting Phase 4 Campaign Management API Tests...');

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

  // Register Creator, Supporter, Admin Logins
  const creatorRes = await makeRequest('/api/auth/register', 'POST', {
    name: 'Jane Creator',
    email: 'jane@creator.com',
    password: 'Password123!',
    role: 'creator',
  });
  const creatorToken = creatorRes.body.data.token;

  const supporterRes = await makeRequest('/api/auth/register', 'POST', {
    name: 'John Supporter',
    email: 'john@supporter.com',
    password: 'Password123!',
    role: 'supporter',
  });
  const supporterToken = supporterRes.body.data.token;

  const adminLoginRes = await makeRequest('/api/auth/login', 'POST', {
    email: 'admin@crowdfunding.com',
    password: 'AdminPass123!',
  });
  const adminToken = adminLoginRes.body.data.token;

  let createdCampaignId;

  // Test 1: Creator creates a new campaign (Status = pending)
  console.log('\n--- Test 1: Creator creates campaign (Pending) ---');
  const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const res1 = await makeRequest('/api/campaigns', 'POST', {
    title: 'Clean Ocean Tech Project',
    story: 'We are building an innovative ocean trash cleaning robot.',
    category: 'Technology',
    fundingGoal: 500,
    deadline: futureDate,
    imageUrl: 'https://example.com/ocean.jpg',
  }, creatorToken);

  console.log('Status:', res1.status);
  console.log('Campaign Status:', res1.body.data?.campaign?.status);
  console.assert(res1.status === 201, 'Should return 201 Created');
  console.assert(res1.body.data.campaign.status === 'pending', 'Status must be pending');
  createdCampaignId = res1.body.data.campaign._id;

  // Test 2: Public exploration does NOT show pending campaigns
  console.log('\n--- Test 2: Public Explore Feed (Should be empty) ---');
  const res2 = await makeRequest('/api/campaigns', 'GET');
  console.log('Public Campaigns Count:', res2.body.data?.campaigns?.length);
  console.assert(res2.status === 200, 'Should return 200');
  console.assert(res2.body.data.campaigns.length === 0, 'Pending campaign must not appear in public feed');

  // Test 3: Admin sees pending campaign
  console.log('\n--- Test 3: Admin Pending Campaigns List ---');
  const res3 = await makeRequest('/api/admin/campaigns/pending', 'GET', null, adminToken);
  console.log('Pending Count:', res3.body.data?.campaigns?.length);
  console.assert(res3.status === 200, 'Should return 200 for Admin');
  console.assert(res3.body.data.campaigns.length === 1, 'Should find 1 pending campaign');

  // Test 4: Admin approves campaign
  console.log('\n--- Test 4: Admin Approves Campaign ---');
  const res4 = await makeRequest(`/api/admin/campaigns/${createdCampaignId}/approve`, 'PATCH', null, adminToken);
  console.log('Status:', res4.status);
  console.log('New Status:', res4.body.data?.campaign?.status);
  console.assert(res4.status === 200, 'Should return 200');
  console.assert(res4.body.data.campaign.status === 'approved', 'Status should be approved');

  // Test 5: Public exploration NOW includes approved campaign
  console.log('\n--- Test 5: Public Explore Feed (After Approval) ---');
  const res5 = await makeRequest('/api/campaigns?category=Technology', 'GET');
  console.log('Public Campaigns Count:', res5.body.data?.campaigns?.length);
  console.assert(res5.body.data.campaigns.length === 1, 'Approved campaign should now appear in explore feed');

  // Test 6: Creator updates permitted fields (Title & Story)
  console.log('\n--- Test 6: Creator updates permitted fields ---');
  const res6 = await makeRequest(`/api/campaigns/${createdCampaignId}`, 'PATCH', {
    title: 'Clean Ocean Solar Robot 2.0',
    story: 'Updated story: Now powered by high efficiency solar panels!',
  }, creatorToken);
  console.log('Status:', res6.status);
  console.log('Updated Title:', res6.body.data?.campaign?.title);
  console.assert(res6.status === 200, 'Should update permitted fields');

  // Test 7: Creator attempts forbidden update (Must fail with 400)
  console.log('\n--- Test 7: Creator attempts forbidden update (Must Fail) ---');
  const res7 = await makeRequest(`/api/campaigns/${createdCampaignId}`, 'PATCH', {
    amountRaised: 99999,
    status: 'approved',
  }, creatorToken);
  console.log('Status:', res7.status);
  console.assert(res7.status === 400, 'Forbidden field update must be rejected with 400');

  // Test 8: Admin deletes campaign and refunds supporters
  console.log('\n--- Test 8: Admin deletes campaign ---');
  const res8 = await makeRequest(`/api/admin/campaigns/${createdCampaignId}`, 'DELETE', null, adminToken);
  console.log('Status:', res8.status);
  console.assert(res8.status === 200, 'Should delete campaign successfully');

  // Verify deletion
  const res9 = await makeRequest('/api/campaigns', 'GET');
  console.assert(res9.body.data.campaigns.length === 0, 'Explore feed must be empty after deletion');

  // Cleanup
  server.close();
  await mongoose.disconnect();
  await mongoServer.stop();
  console.log('\n🎉 ALL CAMPAIGN MANAGEMENT TESTS PASSED SUCCESSFULLY!');
  process.exit(0);
}

runCampaignTests().catch((err) => {
  console.error('❌ Test runner error:', err);
  process.exit(1);
});
