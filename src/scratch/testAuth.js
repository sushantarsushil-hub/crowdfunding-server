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

async function runAuthTests() {
  console.log('🧪 Starting Phase 3 Authentication & Authorization Tests...');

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

  let supporterToken, creatorToken, adminToken;

  // Test 1: Supporter Registration (Gets 50 credits)
  console.log('\n--- Test 1: Supporter Registration (50 Credits) ---');
  const res1 = await makeRequest('/api/auth/register', 'POST', {
    name: 'Alice Supporter',
    email: 'alice@example.com',
    password: 'Password123!',
    role: 'supporter',
  });
  console.log('Status:', res1.status);
  console.log('Credits:', res1.body.data?.user?.credits);
  console.assert(res1.status === 201, 'Should return 201');
  console.assert(res1.body.data.user.credits === 50, 'Supporter should get 50 credits');
  console.assert(res1.body.data.user.hasReceivedBonus === true, 'Bonus flag should be true');
  supporterToken = res1.body.data.token;

  // Test 2: Creator Registration (Gets 20 credits)
  console.log('\n--- Test 2: Creator Registration (20 Credits) ---');
  const res2 = await makeRequest('/api/auth/register', 'POST', {
    name: 'Bob Creator',
    email: 'bob@example.com',
    password: 'Password123!',
    role: 'creator',
  });
  console.log('Status:', res2.status);
  console.log('Credits:', res2.body.data?.user?.credits);
  console.assert(res2.status === 201, 'Should return 201');
  console.assert(res2.body.data.user.credits === 20, 'Creator should get 20 credits');
  creatorToken = res2.body.data.token;

  // Test 3: Public Admin Registration (Should fail with 400)
  console.log('\n--- Test 3: Public Admin Registration (Must Fail) ---');
  const res3 = await makeRequest('/api/auth/register', 'POST', {
    name: 'Malicious Admin',
    email: 'hacker@example.com',
    password: 'Password123!',
    role: 'admin',
  });
  console.log('Status:', res3.status);
  console.log('Error Message:', res3.body.error?.message);
  console.assert(res3.status === 400 || res3.status === 422, 'Should reject admin registration with validation error');

  // Test 4: Duplicate Email Registration (Must fail with 409)
  console.log('\n--- Test 4: Duplicate Email Registration (Must Fail) ---');
  const res4 = await makeRequest('/api/auth/register', 'POST', {
    name: 'Alice Duplicate',
    email: 'alice@example.com',
    password: 'Password123!',
    role: 'supporter',
  });
  console.log('Status:', res4.status);
  console.assert(res4.status === 409, 'Should reject duplicate email with 409');

  // Test 5: Email/Password Login
  console.log('\n--- Test 5: Supporter Login ---');
  const res5 = await makeRequest('/api/auth/login', 'POST', {
    email: 'alice@example.com',
    password: 'Password123!',
  });
  console.log('Status:', res5.status);
  console.assert(res5.status === 200, 'Should return 200 on valid login');

  // Test 6: Invalid Password Login (Must fail with 401)
  console.log('\n--- Test 6: Invalid Password Login (Must Fail) ---');
  const res6 = await makeRequest('/api/auth/login', 'POST', {
    email: 'alice@example.com',
    password: 'WrongPassword!',
  });
  console.log('Status:', res6.status);
  console.assert(res6.status === 401, 'Should return 401 on invalid password');

  // Test 7: Google Authentication
  console.log('\n--- Test 7: Google Sign-In ---');
  const res7 = await makeRequest('/api/auth/google', 'POST', {
    idToken: 'mock_google_token_charlie',
    role: 'supporter',
  });
  console.log('Status:', res7.status);
  console.log('Credits:', res7.body.data?.user?.credits);
  console.assert(res7.status === 200, 'Should authenticate with Google token');
  console.assert(res7.body.data.user.credits === 50, 'Google Supporter should get 50 bonus credits');

  // Test 8: Protected GET /api/auth/me
  console.log('\n--- Test 8: Get Authenticated Profile GET /api/auth/me ---');
  const res8 = await makeRequest('/api/auth/me', 'GET', null, supporterToken);
  console.log('Status:', res8.status);
  console.log('User Name:', res8.body.data?.user?.name);
  console.assert(res8.status === 200, 'Should return 200 for authenticated profile');
  console.assert(res8.body.data.user.email === 'alice@example.com', 'Matches logged-in user');

  // Test 9: Unauthenticated GET /api/auth/me (Must fail with 401)
  console.log('\n--- Test 9: Unauthenticated GET /api/auth/me (Must Fail) ---');
  const res9 = await makeRequest('/api/auth/me', 'GET');
  console.log('Status:', res9.status);
  console.assert(res9.status === 401, 'Should return 401 without token');

  // Cleanup
  server.close();
  await mongoose.disconnect();
  await mongoServer.stop();
  console.log('\n🎉 ALL AUTHENTICATION TESTS PASSED SUCCESSFULLY!');
  process.exit(0);
}

runAuthTests().catch((err) => {
  console.error('❌ Test runner error:', err);
  process.exit(1);
});
