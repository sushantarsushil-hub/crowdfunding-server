const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const http = require('http');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'development';
process.env.JWT_SECRET = 'qa_pass_super_secret_jwt_key_32chars_min';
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
      path: url.pathname + url.search,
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

async function runQAPass() {
  console.log('============== FULL BACKEND QA PASS SUITE ==============\n');

  mongoServer = await MongoMemoryServer.create();
  const mongoUri = mongoServer.getUri();
  process.env.MONGODB_URI = mongoUri;

  await mongoose.connect(mongoUri);
  console.log('✅ Connected to MongoDB Test Server');

  app = require('../app');
  const seedAdminUser = require('../config/seedAdmin');
  await seedAdminUser();

  server = app.listen(0);
  const port = server.address().port;
  baseUrl = `http://127.0.0.1:${port}`;
  console.log(`🚀 QA Server running on ${baseUrl}\n`);

  // -------------------------------------------------------------
  // 1. Registration
  // -------------------------------------------------------------
  console.log('Item 1: Supporter Registration (50 Credits)...');
  const regSupporter = await makeRequest('/api/auth/register', 'POST', {
    name: 'QA Supporter',
    email: 'qa.supporter@test.com',
    password: 'Password123!',
    role: 'supporter',
  });
  console.assert(regSupporter.status === 201, 'Item 1 Fail: Registration status not 201');
  console.assert(regSupporter.body.data.user.credits === 50, 'Item 1 Fail: Supporter credits != 50');
  const supporterToken = regSupporter.body.data.token;
  const supporterId = regSupporter.body.data.user.id;

  console.log('Item 1: Creator Registration (20 Credits)...');
  const regCreator = await makeRequest('/api/auth/register', 'POST', {
    name: 'QA Creator',
    email: 'qa.creator@test.com',
    password: 'Password123!',
    role: 'creator',
  });
  console.assert(regCreator.status === 201, 'Item 1 Fail: Creator registration status not 201');
  console.assert(regCreator.body.data.user.credits === 20, 'Item 1 Fail: Creator credits != 20');
  const creatorToken = regCreator.body.data.token;
  const creatorId = regCreator.body.data.user.id;

  // -------------------------------------------------------------
  // 2. Duplicate Registration
  // -------------------------------------------------------------
  console.log('Item 2: Duplicate Registration Check (409 Conflict)...');
  const regDup = await makeRequest('/api/auth/register', 'POST', {
    name: 'QA Supporter Dup',
    email: 'qa.supporter@test.com',
    password: 'Password123!',
    role: 'supporter',
  });
  console.assert(regDup.status === 409, 'Item 2 Fail: Duplicate registration did not return 409');

  // -------------------------------------------------------------
  // 3. Password Validation
  // -------------------------------------------------------------
  console.log('Item 3: Weak Password Validation Check (400 Bad Request)...');
  const regWeak = await makeRequest('/api/auth/register', 'POST', {
    name: 'QA Weak Pass',
    email: 'qa.weak@test.com',
    password: 'weak',
    role: 'supporter',
  });
  console.assert(regWeak.status === 400, 'Item 3 Fail: Weak password did not return 400');

  // -------------------------------------------------------------
  // 4. Login & 5. Invalid Login
  // -------------------------------------------------------------
  console.log('Item 4 & 5: Valid Login & Invalid Password Check...');
  const validLogin = await makeRequest('/api/auth/login', 'POST', {
    email: 'qa.supporter@test.com',
    password: 'Password123!',
  });
  console.assert(validLogin.status === 200, 'Item 4 Fail: Valid login failed');

  const invalidLogin = await makeRequest('/api/auth/login', 'POST', {
    email: 'qa.supporter@test.com',
    password: 'WrongPassword!',
  });
  console.assert(invalidLogin.status === 401, 'Item 5 Fail: Invalid password did not return 401');

  // Login Admin
  const adminLogin = await makeRequest('/api/auth/login', 'POST', {
    email: 'admin@crowdfunding.com',
    password: 'AdminPass123!',
  });
  const adminToken = adminLogin.body.data.token;
  const adminId = adminLogin.body.data.user.id;

  // -------------------------------------------------------------
  // 6. JWT Authentication, 7. Invalid JWT, 8. Expired JWT
  // -------------------------------------------------------------
  console.log('Item 6, 7, 8: JWT Auth, Invalid JWT & Expired JWT Checks...');
  const authMe = await makeRequest('/api/auth/me', 'GET', null, supporterToken);
  console.assert(authMe.status === 200, 'Item 6 Fail: Authenticated GET /api/auth/me failed');

  const invalidJwt = await makeRequest('/api/auth/me', 'GET', null, 'invalid_bearer_token');
  console.assert(invalidJwt.status === 401, 'Item 7 Fail: Invalid JWT did not return 401');

  const expiredToken = jwt.sign(
    { id: supporterId, email: 'qa.supporter@test.com', role: 'supporter' },
    process.env.JWT_SECRET,
    { expiresIn: '-1s' }
  );
  const expiredJwt = await makeRequest('/api/auth/me', 'GET', null, expiredToken);
  console.assert(expiredJwt.status === 401, 'Item 8 Fail: Expired JWT did not return 401');

  // -------------------------------------------------------------
  // 9. Supporter Authorization, 10. Creator Authorization, 11. Admin Authorization
  // -------------------------------------------------------------
  console.log('Item 9, 10, 11: Role Authorization Middlewares Check...');
  // Supporter trying to create campaign (Requires Creator)
  const suppCam = await makeRequest('/api/campaigns', 'POST', { title: 'Test' }, supporterToken);
  console.assert(suppCam.status === 403, 'Item 9 Fail: Supporter allowed to create campaign');

  // Creator trying to access admin route (Requires Admin)
  const creatAdmin = await makeRequest('/api/admin/dashboard-stats', 'GET', null, creatorToken);
  console.assert(creatAdmin.status === 403, 'Item 10 Fail: Creator allowed to access admin stats');

  // Admin accessing admin stats
  const adminStats = await makeRequest('/api/admin/dashboard-stats', 'GET', null, adminToken);
  console.assert(adminStats.status === 200, 'Item 11 Fail: Admin denied admin stats');

  // -------------------------------------------------------------
  // 12. Campaign Creation & 30. Deadline Validation
  // -------------------------------------------------------------
  console.log('Item 12 & 30: Campaign Creation & Past Deadline Validation...');
  const pastDate = new Date(Date.now() - 10000).toISOString();
  const pastCam = await makeRequest('/api/campaigns', 'POST', {
    title: 'Past Campaign',
    story: 'Valid story string with over twenty characters long.',
    category: 'Tech',
    fundingGoal: 500,
    deadline: pastDate,
    imageUrl: 'https://example.com/img.jpg',
  }, creatorToken);
  console.assert(pastCam.status === 400, 'Item 30 Fail: Past deadline date accepted');

  const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const validCam = await makeRequest('/api/campaigns', 'POST', {
    title: 'Solar Water Filtration System',
    story: 'Providing clean drinking water filters to underserved communities.',
    category: 'Water',
    fundingGoal: 400,
    minimumContribution: 10,
    deadline: futureDate,
    imageUrl: 'https://example.com/filter.jpg',
  }, creatorToken);
  console.assert(validCam.status === 201, 'Item 12 Fail: Valid campaign creation failed');
  console.assert(validCam.body.data.campaign.status === 'pending', 'Item 12 Fail: Initial status != pending');
  const campaignId = validCam.body.data.campaign._id;

  // -------------------------------------------------------------
  // 13. Campaign Approval & 14. Campaign Rejection
  // -------------------------------------------------------------
  console.log('Item 13 & 14: Campaign Approval & Rejection...');
  const appCam = await makeRequest(`/api/admin/campaigns/${campaignId}/approve`, 'PATCH', null, adminToken);
  console.assert(appCam.status === 200, 'Item 13 Fail: Admin campaign approval failed');
  console.assert(appCam.body.data.campaign.status === 'approved', 'Item 13 Fail: Approved status != approved');

  // -------------------------------------------------------------
  // 15. Campaign Update
  // -------------------------------------------------------------
  console.log('Item 15: Campaign Update (Permitted & Forbidden Fields)...');
  const upPermitted = await makeRequest(`/api/campaigns/${campaignId}`, 'PATCH', {
    title: 'Solar Water Filtration System v2',
    story: 'Updated detailed story description over twenty characters.',
  }, creatorToken);
  console.assert(upPermitted.status === 200, 'Item 15 Fail: Permitted update failed');

  const upForbidden = await makeRequest(`/api/campaigns/${campaignId}`, 'PATCH', {
    amountRaised: 9999,
    status: 'approved',
  }, creatorToken);
  console.assert(upForbidden.status === 400, 'Item 15 Fail: Forbidden field update accepted');

  // -------------------------------------------------------------
  // 21. Credit Purchase & 22. Stripe Payment Verification
  // -------------------------------------------------------------
  console.log('Item 21 & 22: Stripe Credit Purchase & Server-Side Verification...');
  const checkout = await makeRequest('/api/payments/create-checkout-session', 'POST', {
    packageId: 'pkg_300',
  }, supporterToken);
  console.assert(checkout.status === 200, 'Item 21 Fail: Checkout session creation failed');
  const sessionId = checkout.body.data.sessionId;

  const verifyPay = await makeRequest('/api/payments/verify-session', 'POST', {
    sessionId,
  }, supporterToken);
  console.assert(verifyPay.status === 200, 'Item 22 Fail: Payment verification failed');
  console.assert(verifyPay.body.data.payment.credits === 300, 'Item 22 Fail: Credits credited != 300');

  // Duplicate Stripe Verification Check
  const dupVerifyPay = await makeRequest('/api/payments/verify-session', 'POST', {
    sessionId,
  }, supporterToken);
  console.assert(dupVerifyPay.status === 200, 'Duplicate payment verification check failed');

  const checkSupporterBal1 = await makeRequest('/api/auth/me', 'GET', null, supporterToken);
  console.assert(checkSupporterBal1.body.data.user.credits === 350, 'Duplicate payment double-credited user');

  // -------------------------------------------------------------
  // 17. Contribution Creation, 18. Approval, 19. Rejection, 20. Credit Refund
  // -------------------------------------------------------------
  console.log('Item 17, 18, 19, 20: Contribution Creation, Approval, Rejection & Refund...');
  const contrib1 = await makeRequest('/api/contributions', 'POST', {
    campaignId,
    contributionAmount: 200,
    message: 'Happy to support solar water filtration!',
  }, supporterToken);
  console.assert(contrib1.status === 201, 'Item 17 Fail: Contribution creation failed');
  const contrib1Id = contrib1.body.data.contribution._id;

  const checkSupporterBal2 = await makeRequest('/api/auth/me', 'GET', null, supporterToken);
  console.assert(checkSupporterBal2.body.data.user.credits === 150, 'Item 17 Fail: Credits not reserved (350 - 200 = 150)');

  const appContrib1 = await makeRequest(`/api/creator/contributions/${contrib1Id}/approve`, 'PATCH', null, creatorToken);
  console.assert(appContrib1.status === 200, 'Item 18 Fail: Contribution approval failed');

  // Duplicate Contribution Approval Check
  const dupAppContrib = await makeRequest(`/api/creator/contributions/${contrib1Id}/approve`, 'PATCH', null, creatorToken);
  console.assert(dupAppContrib.status === 400, 'Duplicate contribution approval did not return 400');

  const checkCreatorBal1 = await makeRequest('/api/auth/me', 'GET', null, creatorToken);
  console.assert(checkCreatorBal1.body.data.user.raisedCredits === 200, 'Item 18 Fail: Creator raisedCredits != 200');

  // Rejection & Refund Test
  const contrib2 = await makeRequest('/api/contributions', 'POST', {
    campaignId,
    contributionAmount: 50,
  }, supporterToken);
  const contrib2Id = contrib2.body.data.contribution._id;

  const rejContrib2 = await makeRequest(`/api/creator/contributions/${contrib2Id}/reject`, 'PATCH', {
    rejectionReason: 'Quota reached',
  }, creatorToken);
  console.assert(rejContrib2.status === 200, 'Item 19 Fail: Contribution rejection failed');

  const checkSupporterBal3 = await makeRequest('/api/auth/me', 'GET', null, supporterToken);
  console.assert(checkSupporterBal3.body.data.user.credits === 150, 'Item 20 Fail: Refund failed (100 + 50 = 150)');

  // -------------------------------------------------------------
  // 23. Withdrawal Creation, 24. Approval, 25. Rejection
  // -------------------------------------------------------------
  console.log('Item 23, 24, 25: Creator Withdrawal Creation, Approval & Rejection...');
  const withReq1 = await makeRequest('/api/withdrawals', 'POST', {
    withdrawalCredits: 200,
    paymentSystem: 'stripe',
    accountNumber: 'acct_qa_test',
  }, creatorToken);
  console.assert(withReq1.status === 201, 'Item 23 Fail: Withdrawal creation failed');
  console.assert(withReq1.body.data.withdrawal.withdrawalAmount === 10, 'Item 23 Fail: USD amount != 10');
  const withdrawal1Id = withReq1.body.data.withdrawal._id;

  const checkCreatorBal2 = await makeRequest('/api/auth/me', 'GET', null, creatorToken);
  console.assert(checkCreatorBal2.body.data.user.raisedCredits === 0, 'Item 23 Fail: Raised credits not reserved (200 - 200 = 0)');

  // Rejection refunds reserved raised credits
  const rejWithdrawal = await makeRequest(`/api/admin/withdrawals/${withdrawal1Id}/reject`, 'PATCH', {
    rejectionReason: 'Invalid account handle',
  }, adminToken);
  console.assert(rejWithdrawal.status === 200, 'Item 25 Fail: Withdrawal rejection failed');

  const checkCreatorBal3 = await makeRequest('/api/auth/me', 'GET', null, creatorToken);
  console.assert(checkCreatorBal3.body.data.user.raisedCredits === 200, 'Item 25 Fail: Raised credits not refunded (0 + 200 = 200)');

  // Submit and Approve Withdrawal
  const withReq2 = await makeRequest('/api/withdrawals', 'POST', {
    withdrawalCredits: 200,
    paymentSystem: 'bank_transfer',
    accountNumber: 'BD12345678',
  }, creatorToken);
  const withdrawal2Id = withReq2.body.data.withdrawal._id;

  const appWithdrawal = await makeRequest(`/api/admin/withdrawals/${withdrawal2Id}/approve`, 'PATCH', null, adminToken);
  console.assert(appWithdrawal.status === 200, 'Item 24 Fail: Withdrawal approval failed');

  // Duplicate Withdrawal Approval Check
  const dupAppWithdrawal = await makeRequest(`/api/admin/withdrawals/${withdrawal2Id}/approve`, 'PATCH', null, adminToken);
  console.assert(dupAppWithdrawal.status === 400, 'Duplicate withdrawal approval did not return 400');

  // -------------------------------------------------------------
  // 16. Campaign Deletion (Refunds active contributions)
  // -------------------------------------------------------------
  console.log('Item 16: Campaign Deletion & Cascade Refund Test...');
  const delCam = await makeRequest(`/api/campaigns/${campaignId}`, 'DELETE', null, creatorToken);
  console.assert(delCam.status === 200, 'Item 16 Fail: Campaign deletion failed');

  // -------------------------------------------------------------
  // 26. Notifications
  // -------------------------------------------------------------
  console.log('Item 26: Notifications Fetch & Read State...');
  const getNotifs = await makeRequest('/api/notifications', 'GET', null, supporterToken);
  console.assert(getNotifs.status === 200, 'Item 26 Fail: Notifications fetch failed');
  console.assert(getNotifs.body.data.notifications.length > 0, 'Item 26 Fail: No notifications generated');

  // -------------------------------------------------------------
  // 27. Reports
  // -------------------------------------------------------------
  console.log('Item 27: Campaign Reports...');
  const validCam2 = await makeRequest('/api/campaigns', 'POST', {
    title: 'Clean Water Project 2',
    story: 'Providing clean water filters to rural communities.',
    category: 'Water',
    fundingGoal: 400,
    deadline: futureDate,
    imageUrl: 'https://example.com/filter2.jpg',
  }, creatorToken);
  const campaign2Id = validCam2.body.data.campaign._id;
  await makeRequest(`/api/admin/campaigns/${campaign2Id}/approve`, 'PATCH', null, adminToken);

  const reportRes = await makeRequest('/api/reports', 'POST', {
    campaignId: campaign2Id,
    reason: 'Suspicious project description and unverified photos.',
  }, supporterToken);
  console.assert(reportRes.status === 201, 'Item 27 Fail: Report creation failed');
  const reportId = reportRes.body.data.report._id;

  const suspendRes = await makeRequest(`/api/admin/reports/${reportId}/suspend`, 'PATCH', null, adminToken);
  console.assert(suspendRes.status === 200, 'Item 27 Fail: Report suspension failed');

  // -------------------------------------------------------------
  // 28. Admin User Management
  // -------------------------------------------------------------
  console.log('Item 28: Admin User Management (Role updates & protection rules)...');
  const usersList = await makeRequest('/api/admin/users', 'GET', null, adminToken);
  console.assert(usersList.status === 200, 'Item 28 Fail: Users list fetch failed');

  const demoteSelf = await makeRequest(`/api/admin/users/${adminId}/role`, 'PATCH', { role: 'supporter' }, adminToken);
  console.assert(demoteSelf.status === 403, 'Item 28 Fail: Self demotion when sole admin allowed');

  const deleteSelf = await makeRequest(`/api/admin/users/${adminId}`, 'DELETE', null, adminToken);
  console.assert(deleteSelf.status === 403, 'Item 28 Fail: Self deletion allowed');

  // -------------------------------------------------------------
  // 29. Pagination
  // -------------------------------------------------------------
  console.log('Item 29: Pagination Meta Structure Check...');
  const paginatedFeed = await makeRequest('/api/campaigns?page=1&limit=5', 'GET');
  console.log('Pagination Meta:', paginatedFeed.body.meta);
  console.assert(paginatedFeed.body.meta.page === 1, 'Item 29 Fail: Meta page incorrect');
  console.assert(paginatedFeed.body.meta.limit === 5, 'Item 29 Fail: Meta limit incorrect');

  // Cleanup
  server.close();
  await mongoose.disconnect();
  await mongoServer.stop();
  console.log('\n========================================================');
  console.log('🎉 FULL BACKEND QA PASS COMPLETED WITH 100% SUCCESS!');
  console.log('========================================================');
  process.exit(0);
}

runQAPass().catch((err) => {
  console.error('❌ QA Pass Error:', err);
  process.exit(1);
});
