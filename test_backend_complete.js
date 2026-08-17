const http = require('http');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

(async () => {
  console.log('🚀 Starting Complete Backend Test Pass...');

  // Start in-memory MongoDB
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();

  process.env.MONGODB_URI = uri;
  process.env.JWT_SECRET = 'test_jwt_secret_key_1234567890';
  process.env.NODE_ENV = 'development';
  process.env.STRIPE_SECRET_KEY = 'sk_test_mock';
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_mock_12345';

  await mongoose.connect(uri);
  console.log('✅ In-Memory MongoDB connected.');

  const app = require('./src/app');

  const server = app.listen(5001, async () => {
    console.log('✅ Test Server listening on port 5001.\n');

    const makeRequest = ({ path, method = 'GET', body = null, token = null, headers = {} }) => {
      return new Promise((resolve, reject) => {
        const payload = body ? JSON.stringify(body) : '';
        const reqHeaders = {
          'Content-Type': 'application/json',
          ...headers,
        };
        if (token) {
          reqHeaders['Authorization'] = `Bearer ${token}`;
        }
        if (body) {
          reqHeaders['Content-Length'] = Buffer.byteLength(payload);
        }

        const req = http.request(
          {
            hostname: 'localhost',
            port: 5001,
            path,
            method,
            headers: reqHeaders,
          },
          (res) => {
            let data = '';
            res.on('data', (chunk) => (data += chunk));
            res.on('end', () => {
              let parsed;
              try {
                parsed = JSON.parse(data);
              } catch (e) {
                parsed = data;
              }
              resolve({ statusCode: res.statusCode, headers: res.headers, body: parsed, raw: data });
            });
          }
        );

        req.on('error', reject);
        if (body) req.write(payload);
        req.end();
      });
    };

    const tests = [];
    let passedCount = 0;
    let failedCount = 0;

    function test(name, fn) {
      tests.push({ name, fn });
    }

    // Shared state variables across tests
    let supporterToken = null;
    let supporterUser = null;
    let creatorToken = null;
    let creatorUser = null;
    let creator2Token = null;
    let creator2User = null;
    let adminToken = null;
    let adminUser = null;
    let testCampaignId = null;
    let testContributionId = null;
    let testWithdrawalId = null;
    let testReportId = null;
    let testNotificationId = null;

    // ==========================================
    // 1. AUTHENTICATION TESTS
    // ==========================================

    test('Auth: Register Supporter with 50 initial bonus credits', async () => {
      const res = await makeRequest({
        path: '/api/v1/auth/register',
        method: 'POST',
        body: {
          name: 'Supporter John',
          email: 'supporter@example.com',
          password: 'Password123',
          role: 'supporter',
        },
      });
      if (res.statusCode !== 201) throw new Error(`Expected status 201, got ${res.statusCode}: ${JSON.stringify(res.body)}`);
      if (res.body.data.user.credits !== 50) throw new Error(`Expected 50 initial credits, got ${res.body.data.user.credits}`);
      supporterToken = res.body.data.token;
      supporterUser = res.body.data.user;
    });

    test('Auth: Register Creator with 20 initial bonus credits', async () => {
      const res = await makeRequest({
        path: '/api/v1/auth/register',
        method: 'POST',
        body: {
          name: 'Creator Alice',
          email: 'creator@example.com',
          password: 'Password123',
          role: 'creator',
        },
      });
      if (res.statusCode !== 201) throw new Error(`Expected status 201, got ${res.statusCode}`);
      if (res.body.data.user.credits !== 20) throw new Error(`Expected 20 initial credits, got ${res.body.data.user.credits}`);
      creatorToken = res.body.data.token;
      creatorUser = res.body.data.user;
    });

    test('Auth: Register Second Creator', async () => {
      const res = await makeRequest({
        path: '/api/v1/auth/register',
        method: 'POST',
        body: {
          name: 'Creator Bob',
          email: 'creator2@example.com',
          password: 'Password123',
          role: 'creator',
        },
      });
      if (res.statusCode !== 201) throw new Error(`Expected status 201, got ${res.statusCode}`);
      creator2Token = res.body.data.token;
      creator2User = res.body.data.user;
    });

    test('Auth: Registration rejection for Admin role', async () => {
      const res = await makeRequest({
        path: '/api/v1/auth/register',
        method: 'POST',
        body: {
          name: 'Fake Admin',
          email: 'admin_fake@example.com',
          password: 'Password123',
          role: 'admin',
        },
      });
      if (res.statusCode !== 422 && res.statusCode !== 403) {
        throw new Error(`Expected status 422/403, got ${res.statusCode}`);
      }
    });

    test('Auth: Duplicate Email registration returns 409', async () => {
      const res = await makeRequest({
        path: '/api/v1/auth/register',
        method: 'POST',
        body: {
          name: 'Duplicate Supporter',
          email: 'supporter@example.com',
          password: 'Password123',
          role: 'supporter',
        },
      });
      if (res.statusCode !== 409) throw new Error(`Expected status 409, got ${res.statusCode}`);
    });

    test('Auth: Invalid Email format returns 422', async () => {
      const res = await makeRequest({
        path: '/api/v1/auth/register',
        method: 'POST',
        body: {
          name: 'Invalid Email User',
          email: 'not-an-email',
          password: 'Password123',
          role: 'supporter',
        },
      });
      if (res.statusCode !== 422) throw new Error(`Expected status 422, got ${res.statusCode}`);
    });

    test('Auth: Weak Password returns 422', async () => {
      const res = await makeRequest({
        path: '/api/v1/auth/register',
        method: 'POST',
        body: {
          name: 'Weak Pass User',
          email: 'weakpass@example.com',
          password: 'weak',
          role: 'supporter',
        },
      });
      if (res.statusCode !== 422) throw new Error(`Expected status 422, got ${res.statusCode}`);
    });

    test('Auth: Login with valid credentials', async () => {
      const res = await makeRequest({
        path: '/api/v1/auth/login',
        method: 'POST',
        body: {
          email: 'supporter@example.com',
          password: 'Password123',
        },
      });
      if (res.statusCode !== 200) throw new Error(`Expected status 200, got ${res.statusCode}`);
      if (!res.body.data.token) throw new Error('Expected JWT token in response');
    });

    test('Auth: Login with incorrect password returns 401', async () => {
      const res = await makeRequest({
        path: '/api/v1/auth/login',
        method: 'POST',
        body: {
          email: 'supporter@example.com',
          password: 'WrongPassword123',
        },
      });
      if (res.statusCode !== 401) throw new Error(`Expected status 401, got ${res.statusCode}`);
    });

    test('Auth: Google OAuth authentication', async () => {
      const res = await makeRequest({
        path: '/api/v1/auth/google',
        method: 'POST',
        body: {
          idToken: 'mock_google_token_test',
          role: 'supporter',
        },
      });
      if (res.statusCode !== 200) throw new Error(`Expected status 200, got ${res.statusCode}`);
      if (!res.body.data.user) throw new Error('Expected user object in response');
    });

    test('Auth: Logout returns 200', async () => {
      const res = await makeRequest({
        path: '/api/v1/auth/logout',
        method: 'POST',
      });
      if (res.statusCode !== 200) throw new Error(`Expected status 200, got ${res.statusCode}`);
    });

    test('Auth: Expired or malformed token returns 401', async () => {
      const expiredToken = jwt.sign({ id: supporterUser.id, role: 'supporter' }, 'test_jwt_secret_key_1234567890', { expiresIn: '-1s' });
      const res = await makeRequest({
        path: '/api/v1/auth/me',
        method: 'GET',
        token: expiredToken,
      });
      if (res.statusCode !== 401) throw new Error(`Expected status 401 for expired token, got ${res.statusCode}`);
    });

    // Directly seed an Admin User for authorization tests
    test('Setup: Seed Admin User directly in DB', async () => {
      const User = require('./src/models/User');
      const adminDoc = await User.create({
        name: 'System Admin',
        email: 'admin@crowdfunding.com',
        passwordHash: 'Password123',
        role: 'admin',
        credits: 0,
        authenticationProvider: 'email',
      });
      const jwtUtils = require('./src/services/authService');
      adminToken = jwtUtils.generateToken(adminDoc);
      adminUser = adminDoc;
    });

    // ==========================================
    // 2. AUTHORIZATION TESTS
    // ==========================================

    test('Authz: Unauthenticated request returns 401', async () => {
      const res = await makeRequest({
        path: '/api/v1/users/me',
        method: 'GET',
      });
      if (res.statusCode !== 401) throw new Error(`Expected status 401, got ${res.statusCode}`);
    });

    test('Authz: Supporter accessing Creator endpoint returns 403', async () => {
      const res = await makeRequest({
        path: '/api/v1/campaigns/my-campaigns',
        method: 'GET',
        token: supporterToken,
      });
      if (res.statusCode !== 403) throw new Error(`Expected status 403, got ${res.statusCode}`);
    });

    test('Authz: Supporter accessing Admin endpoint returns 403', async () => {
      const res = await makeRequest({
        path: '/api/v1/admin/dashboard-stats',
        method: 'GET',
        token: supporterToken,
      });
      if (res.statusCode !== 403) throw new Error(`Expected status 403, got ${res.statusCode}`);
    });

    test('Authz: Creator accessing Admin endpoint returns 403', async () => {
      const res = await makeRequest({
        path: '/api/v1/admin/users',
        method: 'GET',
        token: creatorToken,
      });
      if (res.statusCode !== 403) throw new Error(`Expected status 403, got ${res.statusCode}`);
    });

    test('Authz: Admin access to Admin endpoint returns 200', async () => {
      const res = await makeRequest({
        path: '/api/v1/admin/dashboard-stats',
        method: 'GET',
        token: adminToken,
      });
      if (res.statusCode !== 200) throw new Error(`Expected status 200, got ${res.statusCode}`);
    });

    // ==========================================
    // 3. CAMPAIGNS TESTS
    // ==========================================

    test('Campaigns: Creator creates a campaign (status: pending)', async () => {
      const futureDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
      const res = await makeRequest({
        path: '/api/v1/campaigns',
        method: 'POST',
        token: creatorToken,
        body: {
          title: 'Solar Water Purifier Project',
          story: 'Providing clean and safe drinking water using affordable solar powered water purifiers.',
          category: 'Technology',
          fundingGoal: 500,
          minimumContribution: 10,
          deadline: futureDate,
          imageUrl: 'https://example.com/solar.jpg',
          rewardInfo: 'Early supporter certificate',
        },
      });
      if (res.statusCode !== 201) throw new Error(`Expected status 201, got ${res.statusCode}: ${JSON.stringify(res.body)}`);
      if (res.body.data.campaign.status !== 'pending') throw new Error(`Expected status pending, got ${res.body.data.campaign.status}`);
      testCampaignId = res.body.data.campaign.id || res.body.data.campaign._id;
    });

    test('Campaigns: Creator owner updates campaign', async () => {
      const res = await makeRequest({
        path: `/api/v1/campaigns/${testCampaignId}`,
        method: 'PATCH',
        token: creatorToken,
        body: {
          title: 'Solar Water Purifier Project (Updated)',
          story: 'Providing clean and safe drinking water using advanced solar water purifiers across rural areas.',
        },
      });
      if (res.statusCode !== 200) throw new Error(`Expected status 200, got ${res.statusCode}`);
      if (res.body.data.campaign.title !== 'Solar Water Purifier Project (Updated)') throw new Error('Title update failed');
    });

    test('Campaigns: Unauthorized modification returns 403', async () => {
      const res = await makeRequest({
        path: `/api/v1/campaigns/${testCampaignId}`,
        method: 'PATCH',
        token: creator2Token,
        body: {
          title: 'Hacked Title By Other Creator',
        },
      });
      if (res.statusCode !== 403) throw new Error(`Expected status 403, got ${res.statusCode}`);
    });

    test('Campaigns: Admin approves campaign', async () => {
      const res = await makeRequest({
        path: `/api/v1/admin/campaigns/${testCampaignId}/approve`,
        method: 'PATCH',
        token: adminToken,
      });
      if (res.statusCode !== 200) throw new Error(`Expected status 200, got ${res.statusCode}`);
      if (res.body.data.campaign.status !== 'approved') throw new Error(`Expected status approved, got ${res.body.data.campaign.status}`);
    });

    test('Campaigns: Admin rejects a campaign', async () => {
      // Create another campaign to reject
      const futureDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
      const createRes = await makeRequest({
        path: '/api/v1/campaigns',
        method: 'POST',
        token: creatorToken,
        body: {
          title: 'Rejected Campaign Project',
          story: 'This campaign story is meant to test admin rejection pipeline.',
          category: 'Community',
          fundingGoal: 100,
          deadline: futureDate,
          imageUrl: 'https://example.com/reject.jpg',
        },
      });
      const rejectId = createRes.body.data.campaign.id || createRes.body.data.campaign._id;

      const rejectRes = await makeRequest({
        path: `/api/v1/admin/campaigns/${rejectId}/reject`,
        method: 'PATCH',
        token: adminToken,
        body: { rejectionReason: 'Does not meet safety criteria' },
      });
      if (rejectRes.statusCode !== 200) throw new Error(`Expected status 200, got ${rejectRes.statusCode}`);
      if (rejectRes.body.data.campaign.status !== 'rejected') throw new Error(`Expected status rejected, got ${rejectRes.body.data.campaign.status}`);
    });

    test('Campaigns: Admin suspends a campaign', async () => {
      // Create another campaign to suspend
      const futureDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
      const createRes = await makeRequest({
        path: '/api/v1/campaigns',
        method: 'POST',
        token: creatorToken,
        body: {
          title: 'Suspended Campaign Project',
          story: 'This campaign story is meant to test admin suspension pipeline.',
          category: 'Community',
          fundingGoal: 100,
          deadline: futureDate,
          imageUrl: 'https://example.com/suspend.jpg',
        },
      });
      const suspendId = createRes.body.data.campaign.id || createRes.body.data.campaign._id;

      // Approve it first so it's active
      await makeRequest({
        path: `/api/v1/admin/campaigns/${suspendId}/approve`,
        method: 'PATCH',
        token: adminToken,
      });

      // Admin suspends campaign
      const CampaignService = require('./src/services/campaignService');
      await CampaignService.updateCampaignStatusByAdmin(suspendId, 'suspended');

      const checkRes = await makeRequest({ path: `/api/v1/campaigns/${suspendId}`, method: 'GET' });
      if (checkRes.body.data.campaign.status !== 'suspended') throw new Error('Expected status suspended');
    });

    test('Campaigns: Expired campaign behavior', async () => {
      const Campaign = require('./src/models/Campaign');
      // Create an expired campaign directly in DB
      const expiredCampaign = await Campaign.create({
        title: 'Expired Campaign',
        story: 'This campaign expired yesterday and should not accept contributions.',
        category: 'Tech',
        fundingGoal: 100,
        minimumContribution: 5,
        deadline: new Date(Date.now() - 24 * 60 * 60 * 1000), // yesterday
        imageUrl: 'https://example.com/expired.jpg',
        creatorId: creatorUser.id || creatorUser._id,
        creatorName: creatorUser.name,
        creatorEmail: creatorUser.email,
        status: 'approved',
      });

      // 1. Verify public discovery feed excludes expired campaigns
      const publicFeed = await makeRequest({ path: '/api/v1/campaigns', method: 'GET' });
      const foundInPublic = (publicFeed.body.data || []).some((c) => (c.id || c._id) === expiredCampaign.id.toString());
      if (foundInPublic) throw new Error('Expired campaign should not appear in public feed');

      // 2. Verify contributing to expired campaign returns 400
      const contribRes = await makeRequest({
        path: '/api/v1/contributions',
        method: 'POST',
        token: supporterToken,
        body: {
          campaignId: expiredCampaign.id,
          contributionAmount: 10,
        },
      });
      if (contribRes.statusCode !== 400) throw new Error(`Expected status 400 for expired campaign contribution, got ${contribRes.statusCode}`);
    });

    // ==========================================
    // 4. CONTRIBUTIONS TESTS
    // ==========================================

    test('Contributions: Valid contribution (credits reserved, status pending)', async () => {
      const res = await makeRequest({
        path: '/api/v1/contributions',
        method: 'POST',
        token: supporterToken,
        body: {
          campaignId: testCampaignId,
          contributionAmount: 20,
          message: 'Great project!',
        },
      });
      if (res.statusCode !== 201) throw new Error(`Expected status 201, got ${res.statusCode}: ${JSON.stringify(res.body)}`);
      if (res.body.data.contribution.status !== 'pending') throw new Error('Contribution status should be pending');
      testContributionId = res.body.data.contribution.id || res.body.data.contribution._id;

      // Verify Supporter credits balance decreased from 50 to 30
      const userRes = await makeRequest({ path: '/api/v1/users/me', method: 'GET', token: supporterToken });
      if (userRes.body.data.user.credits !== 30) throw new Error(`Expected supporter credits 30, got ${userRes.body.data.user.credits}`);
    });

    test('Contributions: Insufficient credits returns 400', async () => {
      const res = await makeRequest({
        path: '/api/v1/contributions',
        method: 'POST',
        token: supporterToken,
        body: {
          campaignId: testCampaignId,
          contributionAmount: 1000, // exceeds available 30 credits
        },
      });
      if (res.statusCode !== 400) throw new Error(`Expected status 400, got ${res.statusCode}`);
    });

    test('Contributions: Below minimum contribution returns 400', async () => {
      const res = await makeRequest({
        path: '/api/v1/contributions',
        method: 'POST',
        token: supporterToken,
        body: {
          campaignId: testCampaignId,
          contributionAmount: 2, // minimum set to 10
        },
      });
      if (res.statusCode !== 400) throw new Error(`Expected status 400, got ${res.statusCode}`);
    });

    test('Contributions: Creator approves contribution', async () => {
      const res = await makeRequest({
        path: `/api/v1/contributions/${testContributionId}/approve`,
        method: 'PATCH',
        token: creatorToken,
      });
      if (res.statusCode !== 200) throw new Error(`Expected status 200, got ${res.statusCode}`);
      if (res.body.data.contribution.status !== 'approved') throw new Error('Contribution status should be approved');

      // Verify Creator raisedCredits increased by 20 (from 0 to 20)
      const creatorRes = await makeRequest({ path: '/api/v1/users/me', method: 'GET', token: creatorToken });
      if (creatorRes.body.data.user.raisedCredits !== 20) throw new Error(`Expected creator raisedCredits 20, got ${creatorRes.body.data.user.raisedCredits}`);
    });

    test('Contributions: Duplicate approval returns 400', async () => {
      const res = await makeRequest({
        path: `/api/v1/contributions/${testContributionId}/approve`,
        method: 'PATCH',
        token: creatorToken,
      });
      if (res.statusCode !== 400) throw new Error(`Expected status 400, got ${res.statusCode}`);
    });

    test('Contributions: Rejection refunds held credits back to Supporter', async () => {
      // Place another contribution of 15 credits (Supporter has 30 credits -> 15 credits left)
      const placeRes = await makeRequest({
        path: '/api/v1/contributions',
        method: 'POST',
        token: supporterToken,
        body: { campaignId: testCampaignId, contributionAmount: 15 },
      });
      const rejectContribId = placeRes.body.data.contribution.id || placeRes.body.data.contribution._id;

      // Creator rejects the contribution
      const rejectRes = await makeRequest({
        path: `/api/v1/contributions/${rejectContribId}/reject`,
        method: 'PATCH',
        token: creatorToken,
        body: { rejectionReason: 'Not needed at this time' },
      });
      if (rejectRes.statusCode !== 200) throw new Error(`Expected status 200, got ${rejectRes.statusCode}`);

      // Verify Supporter credits returned back to 30
      const userRes = await makeRequest({ path: '/api/v1/users/me', method: 'GET', token: supporterToken });
      if (userRes.body.data.user.credits !== 30) throw new Error(`Expected supporter credits refunded back to 30, got ${userRes.body.data.user.credits}`);
    });

    test('Contributions: Duplicate rejection returns 400', async () => {
      // Place another contribution to reject twice
      const placeRes = await makeRequest({
        path: '/api/v1/contributions',
        method: 'POST',
        token: supporterToken,
        body: { campaignId: testCampaignId, contributionAmount: 10 },
      });
      const cId = placeRes.body.data.contribution.id || placeRes.body.data.contribution._id;

      // Rejection 1
      await makeRequest({ path: `/api/v1/contributions/${cId}/reject`, method: 'PATCH', token: creatorToken });

      // Rejection 2 (Duplicate)
      const dupRes = await makeRequest({ path: `/api/v1/contributions/${cId}/reject`, method: 'PATCH', token: creatorToken });
      if (dupRes.statusCode !== 400) throw new Error(`Expected status 400 for duplicate rejection, got ${dupRes.statusCode}`);
    });

    // ==========================================
    // 5. PAYMENTS & WEBHOOK TESTS
    // ==========================================

    let testSessionId = null;

    test('Payments: Create checkout session for valid package (credits_100)', async () => {
      const res = await makeRequest({
        path: '/api/v1/payments/create-checkout-session',
        method: 'POST',
        token: supporterToken,
        body: { packageId: 'credits_100' },
      });
      if (res.statusCode !== 200) throw new Error(`Expected status 200, got ${res.statusCode}: ${JSON.stringify(res.body)}`);
      if (!res.body.data.sessionId) throw new Error('Expected sessionId in response');
      testSessionId = res.body.data.sessionId;
    });

    test('Payments: Create checkout session for invalid package returns 400/422', async () => {
      const res = await makeRequest({
        path: '/api/v1/payments/create-checkout-session',
        method: 'POST',
        token: supporterToken,
        body: { packageId: 'invalid_package' },
      });
      if (res.statusCode !== 400 && res.statusCode !== 422) throw new Error(`Expected status 400/422, got ${res.statusCode}`);
    });

    test('Payments: Verify payment session and fulfill credits idempotently', async () => {
      const res = await makeRequest({
        path: '/api/v1/payments/verify-session',
        method: 'POST',
        token: supporterToken,
        body: { sessionId: testSessionId },
      });
      if (res.statusCode !== 200) throw new Error(`Expected status 200, got ${res.statusCode}`);

      // Verify Supporter received 100 credits (30 + 100 = 130 credits)
      const userRes = await makeRequest({ path: '/api/v1/users/me', method: 'GET', token: supporterToken });
      if (userRes.body.data.user.credits !== 130) throw new Error(`Expected supporter credits 130 after purchase, got ${userRes.body.data.user.credits}`);
    });

    test('Payments: Duplicate webhook / payment fulfillment does not double grant credits', async () => {
      const StripeService = require('./src/services/stripeService');
      const mockSession = {
        id: testSessionId,
        payment_status: 'paid',
        payment_intent: 'pi_mock_dup',
        currency: 'usd',
        customer_email: supporterUser.email,
        metadata: {
          userId: supporterUser.id || supporterUser._id,
          userEmail: supporterUser.email,
          packageId: 'credits_100',
          credits: '100',
          amountUSD: '10',
        },
      };

      // Call fulfillPaymentOrder a second time
      await StripeService.fulfillPaymentOrder(mockSession);

      // Verify credits remain 130 and did NOT become 230!
      const userRes = await makeRequest({ path: '/api/v1/users/me', method: 'GET', token: supporterToken });
      if (userRes.body.data.user.credits !== 130) throw new Error(`Expected credits to remain 130 after duplicate webhook, got ${userRes.body.data.user.credits}`);
    });

    test('Payments: Invalid webhook signature returns 400', async () => {
      const res = await makeRequest({
        path: '/api/v1/payments/webhook',
        method: 'POST',
        headers: { 'stripe-signature': 'invalid_signature_string' },
        body: { type: 'checkout.session.completed' },
      });
      if (res.statusCode !== 400) throw new Error(`Expected status 400, got ${res.statusCode}`);
    });

    // ==========================================
    // 6. WITHDRAWALS TESTS
    // ==========================================

    test('Withdrawals: Request below minimum (100 credits < 200 min) returns 400', async () => {
      const res = await makeRequest({
        path: '/api/v1/withdrawals',
        method: 'POST',
        token: creatorToken,
        body: {
          withdrawalCredits: 100,
          paymentSystem: 'bank_transfer',
          accountNumber: 'ACC-123456',
        },
      });
      if (res.statusCode !== 400 && res.statusCode !== 422) throw new Error(`Expected status 400/422, got ${res.statusCode}`);
    });

    test('Withdrawals: Insufficient raised credits returns 400', async () => {
      // Creator currently has 20 raisedCredits from approved contribution
      const res = await makeRequest({
        path: '/api/v1/withdrawals',
        method: 'POST',
        token: creatorToken,
        body: {
          withdrawalCredits: 500, // exceeds 20 raisedCredits
          paymentSystem: 'bank_transfer',
          accountNumber: 'ACC-123456',
        },
      });
      if (res.statusCode !== 400) throw new Error(`Expected status 400, got ${res.statusCode}`);
    });

    test('Withdrawals: Valid withdrawal request (Min 200 raised credits)', async () => {
      const User = require('./src/models/User');
      // Grant Creator 300 raisedCredits to test withdrawal pipeline
      await User.findByIdAndUpdate(creatorUser.id || creatorUser._id, { raisedCredits: 300 });

      const res = await makeRequest({
        path: '/api/v1/withdrawals',
        method: 'POST',
        token: creatorToken,
        body: {
          withdrawalCredits: 200,
          paymentSystem: 'bank_transfer',
          accountNumber: 'ACC-987654321',
        },
      });
      if (res.statusCode !== 201) throw new Error(`Expected status 201, got ${res.statusCode}: ${JSON.stringify(res.body)}`);
      testWithdrawalId = res.body.data.withdrawal.id || res.body.data.withdrawal._id;

      // Verify Creator raisedCredits atomically decreased from 300 to 100
      const creatorRes = await makeRequest({ path: '/api/v1/users/me', method: 'GET', token: creatorToken });
      if (creatorRes.body.data.user.raisedCredits !== 100) throw new Error(`Expected raisedCredits 100, got ${creatorRes.body.data.user.raisedCredits}`);
    });

    test('Withdrawals: Admin approves withdrawal request', async () => {
      const res = await makeRequest({
        path: `/api/v1/admin/withdrawals/${testWithdrawalId}/approve`,
        method: 'PATCH',
        token: adminToken,
      });
      if (res.statusCode !== 200) throw new Error(`Expected status 200, got ${res.statusCode}`);
      if (res.body.data.withdrawal.status !== 'approved') throw new Error('Expected status approved');
    });

    test('Withdrawals: Duplicate approval returns 400', async () => {
      const res = await makeRequest({
        path: `/api/v1/admin/withdrawals/${testWithdrawalId}/approve`,
        method: 'PATCH',
        token: adminToken,
      });
      if (res.statusCode !== 400) throw new Error(`Expected status 400, got ${res.statusCode}`);
    });

    test('Withdrawals: Admin rejection refunds reserved raised credits back to Creator', async () => {
      // Creator submits another withdrawal for 200 credits
      const User = require('./src/models/User');
      await User.findByIdAndUpdate(creatorUser.id || creatorUser._id, { raisedCredits: 200 });

      const reqRes = await makeRequest({
        path: '/api/v1/withdrawals',
        method: 'POST',
        token: creatorToken,
        body: {
          withdrawalCredits: 200,
          paymentSystem: 'stripe',
          accountNumber: 'acct_stripe_123',
        },
      });
      const rejectWId = reqRes.body.data.withdrawal.id || reqRes.body.data.withdrawal._id;

      // Admin rejects withdrawal
      const rejectRes = await makeRequest({
        path: `/api/v1/admin/withdrawals/${rejectWId}/reject`,
        method: 'PATCH',
        token: adminToken,
        body: { rejectionReason: 'Incorrect bank details' },
      });
      if (rejectRes.statusCode !== 200) throw new Error(`Expected status 200, got ${rejectRes.statusCode}`);

      // Verify Creator raisedCredits refunded back from 0 to 200
      const creatorRes = await makeRequest({ path: '/api/v1/users/me', method: 'GET', token: creatorToken });
      if (creatorRes.body.data.user.raisedCredits !== 200) throw new Error(`Expected raisedCredits refunded to 200, got ${creatorRes.body.data.user.raisedCredits}`);
    });

    // ==========================================
    // 7. REPORTS TESTS
    // ==========================================

    test('Reports: Supporter submits report against live campaign', async () => {
      const res = await makeRequest({
        path: '/api/v1/reports',
        method: 'POST',
        token: supporterToken,
        body: {
          campaignId: testCampaignId,
          reason: 'Suspicious campaign activity and unverified claims.',
        },
      });
      if (res.statusCode !== 201) throw new Error(`Expected status 201, got ${res.statusCode}: ${JSON.stringify(res.body)}`);
      testReportId = res.body.data.report.id || res.body.data.report._id;
    });

    test('Reports: Duplicate report returns 409', async () => {
      const res = await makeRequest({
        path: '/api/v1/reports',
        method: 'POST',
        token: supporterToken,
        body: {
          campaignId: testCampaignId,
          reason: 'Duplicate active report submission test.',
        },
      });
      if (res.statusCode !== 409) throw new Error(`Expected status 409, got ${res.statusCode}`);
    });

    test('Reports: Admin lists and resolves report', async () => {
      const listRes = await makeRequest({
        path: '/api/v1/admin/reports',
        method: 'GET',
        token: adminToken,
      });
      if (listRes.statusCode !== 200) throw new Error(`Expected status 200, got ${listRes.statusCode}`);

      const resolveRes = await makeRequest({
        path: `/api/v1/admin/reports/${testReportId}/resolve`,
        method: 'PATCH',
        token: adminToken,
      });
      if (resolveRes.statusCode !== 200) throw new Error(`Expected status 200, got ${resolveRes.statusCode}`);
      if (resolveRes.body.data.report.status !== 'resolved') throw new Error('Expected report status resolved');
    });

    // ==========================================
    // 8. NOTIFICATIONS TESTS
    // ==========================================

    test('Notifications: User retrieves paginated notifications', async () => {
      const res = await makeRequest({
        path: '/api/v1/notifications',
        method: 'GET',
        token: supporterToken,
      });
      if (res.statusCode !== 200) throw new Error(`Expected status 200, got ${res.statusCode}`);
      if (!Array.isArray(res.body.data.notifications)) throw new Error('Expected array of notifications');
      if (res.body.data.notifications.length > 0) {
        testNotificationId = res.body.data.notifications[0].id || res.body.data.notifications[0]._id;
      }
    });

    test('Notifications: Mark single notification as read', async () => {
      if (!testNotificationId) return;
      const res = await makeRequest({
        path: `/api/v1/notifications/${testNotificationId}/read`,
        method: 'PATCH',
        token: supporterToken,
      });
      if (res.statusCode !== 200) throw new Error(`Expected status 200, got ${res.statusCode}`);
    });

    test('Notifications: Mark all notifications as read', async () => {
      const res = await makeRequest({
        path: '/api/v1/notifications/read-all',
        method: 'PATCH',
        token: supporterToken,
      });
      if (res.statusCode !== 200) throw new Error(`Expected status 200, got ${res.statusCode}`);
    });

    // ==========================================
    // 9. PAGINATION & FILTERING TESTS
    // ==========================================

    test('Pagination & Filtering: Public campaign feed parameters', async () => {
      const res = await makeRequest({
        path: '/api/v1/campaigns?page=1&limit=5&category=Technology&sort=newest',
        method: 'GET',
      });
      if (res.statusCode !== 200) throw new Error(`Expected status 200, got ${res.statusCode}`);
      if (!res.body.pagination) throw new Error('Expected pagination object in response');
      if (res.body.pagination.currentPage !== 1) throw new Error('Expected page 1');
    });

    // ==========================================
    // 10. MONGODB ERRORS TESTS
    // ==========================================

    test('MongoDB Errors: Invalid ObjectId CastError returns 400', async () => {
      const res = await makeRequest({
        path: '/api/v1/campaigns/invalid-mongo-id-123',
        method: 'GET',
      });
      if (res.statusCode !== 400) throw new Error(`Expected status 400 for CastError, got ${res.statusCode}`);
    });

    // ==========================================
    // 11. VALIDATION TESTS
    // ==========================================

    test('Validation: Missing required fields returns 422 structured errors', async () => {
      const res = await makeRequest({
        path: '/api/v1/auth/register',
        method: 'POST',
        body: {},
      });
      if (res.statusCode !== 422) throw new Error(`Expected status 422, got ${res.statusCode}`);
      if (!res.body.errors || !Array.isArray(res.body.errors)) throw new Error('Expected structured errors array');
    });

    // ==========================================
    // 12. CORS TESTS
    // ==========================================

    test('CORS: OPTIONS preflight request handling', async () => {
      const res = await makeRequest({
        path: '/api/v1/campaigns',
        method: 'OPTIONS',
        headers: {
          'Origin': 'http://localhost:5173',
          'Access-Control-Request-Method': 'GET',
        },
      });
      if (res.statusCode !== 204 && res.statusCode !== 200) {
        throw new Error(`Expected status 204/200 for OPTIONS preflight, got ${res.statusCode}`);
      }
      if (!res.headers['access-control-allow-origin'] && !res.headers['access-control-allow-credentials']) {
        throw new Error('Expected CORS headers in preflight response');
      }
    });

    // ==========================================
    // 13. PRODUCTION HEALTH SYSTEM TESTS
    // ==========================================

    test('Health: GET /api/health returns API status, DB connection, environment, timestamp', async () => {
      const res = await makeRequest({
        path: '/api/health',
        method: 'GET',
      });
      if (res.statusCode !== 200) throw new Error(`Expected status 200, got ${res.statusCode}: ${JSON.stringify(res.body)}`);
      if (res.body.status !== 'ok') throw new Error(`Expected status 'ok', got ${res.body.status}`);
      if (!res.body.database || !res.body.database.connected) throw new Error('Expected database connected to be true');
      if (!res.body.api || !res.body.api.environment) throw new Error('Expected environment in API payload');
      if (!res.body.api.timestamp) throw new Error('Expected timestamp in API payload');

      // Verify no secrets or credentials exposed
      const rawText = JSON.stringify(res.body);
      if (rawText.includes('password') || rawText.includes('secret') || rawText.includes('mongodb://') || rawText.includes('mongodb+srv://')) {
        throw new Error('Health check payload leaked sensitive information!');
      }
    });

    // --- RUN ALL TESTS IN SEQUENTIAL PIPELINE ---
    for (let i = 0; i < tests.length; i++) {
      const { name, fn } = tests[i];
      try {
        await fn();
        passedCount++;
        console.log(`  ✅ [PASS ${i + 1}/${tests.length}] ${name}`);
      } catch (err) {
        failedCount++;
        console.error(`  ❌ [FAIL ${i + 1}/${tests.length}] ${name}`);
        console.error(`     Reason: ${err.message}\n`);
      }
    }

    console.log(`\n==========================================`);
    console.log(`RESULTS: ${passedCount} PASSED, ${failedCount} FAILED out of ${tests.length} tests.`);
    console.log(`==========================================\n`);

    server.close();
    await mongoose.connection.close();
    await mongod.stop();

    process.exit(failedCount > 0 ? 1 : 0);
  });
})();
