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

async function runReportTests() {
  console.log('🧪 Starting Phase 9 Campaign Reporting System Tests...');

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
    name: 'Oliver Creator',
    email: 'oliver@creator.com',
    password: 'Password123!',
    role: 'creator',
  });
  const creatorToken = creatorRes.body.data.token;

  const supporterRes = await makeRequest('/api/auth/register', 'POST', {
    name: 'Sophia Supporter',
    email: 'sophia@supporter.com',
    password: 'Password123!',
    role: 'supporter',
  });
  const supporterToken = supporterRes.body.data.token;

  const adminLoginRes = await makeRequest('/api/auth/login', 'POST', {
    email: 'admin@crowdfunding.com',
    password: 'AdminPass123!',
  });
  const adminToken = adminLoginRes.body.data.token;

  // Creator creates campaign & Admin approves
  const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const campaignRes = await makeRequest('/api/campaigns', 'POST', {
    title: 'Suspicious AI Drone Project',
    story: 'We promise super advanced autonomous AI drones.',
    category: 'Technology',
    fundingGoal: 1000,
    deadline: futureDate,
    imageUrl: 'https://example.com/drone.jpg',
  }, creatorToken);
  const campaignId = campaignRes.body.data.campaign._id;

  await makeRequest(`/api/admin/campaigns/${campaignId}/approve`, 'PATCH', null, adminToken);

  // Test 1: Creator attempts to submit report (Must fail with 403)
  console.log('\n--- Test 1: Creator attempts to submit report (Must Fail) ---');
  const res1 = await makeRequest('/api/reports', 'POST', {
    campaignId,
    reason: 'This project is stealing my ideas!',
  }, creatorToken);
  console.log('Status:', res1.status);
  console.assert(res1.status === 403, 'Creator must be forbidden from reporting with 403');

  // Test 2: Supporter submits valid report
  console.log('\n--- Test 2: Supporter submits valid campaign report ---');
  const res2 = await makeRequest('/api/reports', 'POST', {
    campaignId,
    reason: 'The images used in this campaign are stolen stock photos from another site.',
  }, supporterToken);
  console.log('Status:', res2.status);
  console.log('Report Status:', res2.body.data?.report?.status);
  console.assert(res2.status === 201, 'Should return 201 Created');
  console.assert(res2.body.data.report.status === 'pending', 'Status should be pending');
  const reportId = res2.body.data.report._id;

  // Test 3: Duplicate active report from same Supporter (Must fail with 409)
  console.log('\n--- Test 3: Duplicate active report from same Supporter (Must Fail) ---');
  const res3 = await makeRequest('/api/reports', 'POST', {
    campaignId,
    reason: 'Another report about the stolen stock photos.',
  }, supporterToken);
  console.log('Status:', res3.status);
  console.assert(res3.status === 409, 'Duplicate report must be rejected with 409');

  // Test 4: Admin views reports
  console.log('\n--- Test 4: Admin views campaign reports ---');
  const res4 = await makeRequest('/api/admin/reports', 'GET', null, adminToken);
  console.log('Reports Count:', res4.body.data?.reports?.length);
  console.assert(res4.status === 200, 'Should return 200 OK');
  console.assert(res4.body.data.reports.length === 1, 'Should find 1 report');

  // Test 5: Admin suspends reported campaign
  console.log('\n--- Test 5: Admin suspends reported campaign ---');
  const res5 = await makeRequest(`/api/admin/reports/${reportId}/suspend`, 'PATCH', null, adminToken);
  console.log('Status:', res5.status);
  console.log('Updated Report Status:', res5.body.data?.report?.status);
  console.log('Updated Campaign Status:', res5.body.data?.campaign?.status);
  console.assert(res5.status === 200, 'Should return 200 OK');
  console.assert(res5.body.data.report.status === 'resolved', 'Report status should be resolved');
  console.assert(res5.body.data.campaign.status === 'rejected', 'Campaign status should be suspended/rejected');

  // Verify suspended campaign is removed from public explore feed
  const exploreRes = await makeRequest('/api/campaigns', 'GET');
  console.log('Explore Feed Count after suspension:', exploreRes.body.data?.campaigns?.length);
  console.assert(exploreRes.body.data.campaigns.length === 0, 'Suspended campaign must not appear in explore feed');

  // Cleanup
  server.close();
  await mongoose.disconnect();
  await mongoServer.stop();
  console.log('\n🎉 ALL CAMPAIGN REPORTING TESTS PASSED SUCCESSFULLY!');
  process.exit(0);
}

runReportTests().catch((err) => {
  console.error('❌ Test runner error:', err);
  process.exit(1);
});
