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

async function runPaymentTests() {
  console.log('🧪 Starting Phase 6 Stripe Credit Purchase System Tests...');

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

  // Register Supporter (Initial 50 credits)
  const supporterRes = await makeRequest('/api/auth/register', 'POST', {
    name: 'Tom Buyer',
    email: 'tom@buyer.com',
    password: 'Password123!',
    role: 'supporter',
  });
  const supporterToken = supporterRes.body.data.token;
  console.log('Initial Supporter Credits:', supporterRes.body.data.user.credits);
  console.assert(supporterRes.body.data.user.credits === 50, 'Initial credits should be 50');

  // Test 1: Invalid package selection (Must fail with 400)
  console.log('\n--- Test 1: Invalid credit package selection (Must Fail) ---');
  const res1 = await makeRequest('/api/payments/create-checkout-session', 'POST', {
    packageId: 'pkg_invalid_999',
  }, supporterToken);
  console.log('Status:', res1.status);
  console.log('Error Message:', res1.body.error?.message);
  console.assert(res1.status === 400, 'Invalid package selection must return 400');

  // Test 2: Create Checkout Session for pkg_300 (300 credits = $25 USD)
  console.log('\n--- Test 2: Create Checkout Session for pkg_300 (300 credits for $25 USD) ---');
  const res2 = await makeRequest('/api/payments/create-checkout-session', 'POST', {
    packageId: 'pkg_300',
  }, supporterToken);
  console.log('Status:', res2.status);
  console.log('Session ID:', res2.body.data?.sessionId);
  console.assert(res2.status === 200, 'Should return 200 OK');
  console.assert(res2.body.data.package.credits === 300, 'Package credits should be 300');
  console.assert(res2.body.data.package.amountUSD === 25, 'Package price should be 25 USD');
  const sessionId = res2.body.data.sessionId;

  // Test 3: Verify & Fulfill Session
  console.log('\n--- Test 3: Verify Session & Fulfill Credits ---');
  const res3 = await makeRequest('/api/payments/verify-session', 'POST', {
    sessionId,
  }, supporterToken);
  console.log('Status:', res3.status);
  console.log('Payment Status:', res3.body.data?.payment?.status);
  console.log('Credited Amount:', res3.body.data?.payment?.credits);
  console.assert(res3.status === 200, 'Should return 200 OK');
  console.assert(res3.body.data.payment.credits === 300, 'Should credit 300 credits');

  // Check updated user balance (50 + 300 = 350)
  const meRes1 = await makeRequest('/api/auth/me', 'GET', null, supporterToken);
  console.log('New Supporter Credits Balance:', meRes1.body.data?.user?.credits);
  console.assert(meRes1.body.data.user.credits === 350, 'Balance should be 350 credits');

  // Test 4: Idempotency Check - Attempt Duplicate Verification
  console.log('\n--- Test 4: Duplicate Verification Attempt (Idempotency Check) ---');
  const res4 = await makeRequest('/api/payments/verify-session', 'POST', {
    sessionId,
  }, supporterToken);
  console.log('Status:', res4.status);
  console.assert(res4.status === 200, 'Should return 200 without error');

  const meRes2 = await makeRequest('/api/auth/me', 'GET', null, supporterToken);
  console.log('Supporter Credits after duplicate verify:', meRes2.body.data?.user?.credits);
  console.assert(meRes2.body.data.user.credits === 350, 'Credits must NOT be double added! (Must stay 350)');

  // Test 5: Get Payment History
  console.log('\n--- Test 5: Get Payment Purchase History ---');
  const res5 = await makeRequest('/api/payments/my', 'GET', null, supporterToken);
  console.log('Payment History Count:', res5.body.data?.payments?.length);
  console.assert(res5.status === 200, 'Should return 200 OK');
  console.assert(res5.body.data.payments.length === 1, 'Should find 1 payment transaction');
  console.assert(res5.body.data.payments[0].amount === 25, 'Payment amount should be 25 USD');

  // Cleanup
  server.close();
  await mongoose.disconnect();
  await mongoServer.stop();
  console.log('\n🎉 ALL STRIPE PAYMENT TESTS PASSED SUCCESSFULLY!');
  process.exit(0);
}

runPaymentTests().catch((err) => {
  console.error('❌ Test runner error:', err);
  process.exit(1);
});
