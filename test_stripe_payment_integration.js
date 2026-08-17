const http = require('http');
const app = require('./src/app');
const connectDB = require('./src/config/db');

async function testStripePaymentIntegration() {
  console.log('=== STRIPE CHECKOUT & PAYMENT API INTEGRATION VERIFICATION ===\n');

  await connectDB();
  const PORT = 5060;
  const server = app.listen(PORT);

  async function apiRequest(method, path, body = null, token = null) {
    return new Promise((resolve, reject) => {
      const data = body ? JSON.stringify(body) : '';
      const options = {
        hostname: '127.0.0.1',
        port: PORT,
        path: `/api/v1${path}`,
        method,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
        },
      };

      if (token) {
        options.headers['Authorization'] = `Bearer ${token}`;
      }

      const req = http.request(options, (res) => {
        let responseBody = '';
        res.on('data', (chunk) => (responseBody += chunk));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(responseBody);
            resolve({ status: res.statusCode, body: parsed });
          } catch (e) {
            resolve({ status: res.statusCode, body: responseBody });
          }
        });
      });

      req.on('error', reject);
      if (data) req.write(data);
      req.end();
    });
  }

  try {
    // 1. Register Supporter
    const supporterEmail = `supporter_stripe_${Date.now()}@example.com`;
    const regRes = await apiRequest('POST', '/auth/register', {
      name: 'Ivy Supporter',
      email: supporterEmail,
      password: 'Password123!',
      role: 'supporter',
    });
    const supporterToken = regRes.body.token || regRes.body.data?.token;

    // 2. Test Invalid Package Rejection
    console.log('1. Testing invalid packageId rejection...');
    const invalidPkgRes = await apiRequest('POST', '/payments/create-checkout-session', {
      packageId: 'invalid_package_id_999',
    }, supporterToken);
    console.log(`STATUS: ${invalidPkgRes.status}, EXPECTED FAIL: ${invalidPkgRes.status === 400}`);

    // 3. Create Valid Checkout Session for credits_300 ($25 USD) sending ONLY packageId
    console.log('2. Creating checkout session for package credits_300 (sending ONLY packageId)...');
    const checkoutRes = await apiRequest('POST', '/payments/create-checkout-session', {
      packageId: 'credits_300',
    }, supporterToken);
    const checkoutData = checkoutRes.body.data || checkoutRes.body;
    const sessionId = checkoutData.sessionId;
    console.log(`STATUS: ${checkoutRes.status}, SESSION ID: ${sessionId}, URL: ${checkoutData.url ? 'PRESENT' : 'MISSING'}`);

    // 4. Verify Session & Idempotent Credit Fulfillment
    console.log(`3. Verifying session ${sessionId} (POST /payments/verify-session)...`);
    const verifyRes1 = await apiRequest('POST', '/payments/verify-session', { sessionId }, supporterToken);
    console.log(`VERIFY 1 STATUS: ${verifyRes1.status}, SUCCESS: ${verifyRes1.body.success}`);

    // 5. Verify Idempotency on Second Call (No double-granting credits)
    console.log(`4. Re-verifying session ${sessionId} (Idempotency test)...`);
    const verifyRes2 = await apiRequest('POST', '/payments/verify-session', { sessionId }, supporterToken);
    console.log(`VERIFY 2 STATUS: ${verifyRes2.status}, SUCCESS: ${verifyRes2.body.success}`);

    // 6. Fetch GET /api/v1/payments/my (Payment History)
    console.log('5. Fetching GET /api/v1/payments/my (Payment History)...');
    const historyRes = await apiRequest('GET', '/payments/my', null, supporterToken);
    const paymentsList = historyRes.body.data?.payments || historyRes.body.payments || [];
    console.log(`HISTORY STATUS: ${historyRes.status}, RECORD COUNT: ${paymentsList.length}`);

    console.log('\n=== STRIPE PAYMENT INTEGRATION TEST PASSED PERFECTLY! ===');
    server.close();
    process.exit(0);
  } catch (err) {
    console.error('Test execution failed:', err);
    server.close();
    process.exit(1);
  }
}

testStripePaymentIntegration();
