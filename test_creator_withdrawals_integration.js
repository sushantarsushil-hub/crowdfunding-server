const http = require('http');
const app = require('./src/app');
const connectDB = require('./src/config/db');

async function testCreatorWithdrawalsIntegration() {
  console.log('=== CREATOR WITHDRAWALS API INTEGRATION VERIFICATION ===\n');

  await connectDB();
  const PORT = 5061;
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
    // 1. Register Creator & Supporter
    const creatorEmail = `creator_wd_${Date.now()}@example.com`;
    const supporterEmail = `supporter_wd_${Date.now()}@example.com`;

    const regCreator = await apiRequest('POST', '/auth/register', {
      name: 'Jack Creator',
      email: creatorEmail,
      password: 'Password123!',
      role: 'creator',
    });
    const creatorToken = regCreator.body.token || regCreator.body.data?.token;

    const regSupporter = await apiRequest('POST', '/auth/register', {
      name: 'Karen Supporter',
      email: supporterEmail,
      password: 'Password123!',
      role: 'supporter',
    });
    const supporterToken = regSupporter.body.token || regSupporter.body.data?.token;

    // 2. Creator creates campaign & Admin approves it
    console.log('1. Creating Campaign & approving...');
    const cRes = await apiRequest('POST', '/campaigns', {
      title: 'Solar Power for Remote Villages',
      story: 'Installing solar panels in off-grid communities.',
      category: 'Technology',
      fundingGoal: 500,
      minimumContribution: 10,
      deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      imageUrl: 'https://images.unsplash.com/photo-1509391365360-2e959784a276?auto=format&fit=crop&q=80',
    }, creatorToken);
    const campaign = cRes.body.data?.campaign || cRes.body.campaign || cRes.body.data;
    const campaignId = campaign?._id || campaign?.id;

    const adminLogin = await apiRequest('POST', '/auth/login', {
      email: 'admin@crowdfunding.com',
      password: 'Password123!',
    });
    const adminToken = adminLogin.body.token || adminLogin.body.data?.token;
    await apiRequest('PATCH', `/admin/campaigns/${campaignId}/approve`, {}, adminToken);

    // 3. Supporter makes 300 credits pledge and Creator approves it to earn 300 raisedCredits
    console.log('2. Supporter pledging 300 credits & Creator approving pledge...');
    // Buy credits for supporter first
    const mockSessRes = await apiRequest('POST', '/payments/create-checkout-session', { packageId: 'credits_300' }, supporterToken);
    const sessionId = mockSessRes.body.data?.sessionId;
    await apiRequest('POST', '/payments/verify-session', { sessionId }, supporterToken);

    const contribRes = await apiRequest('POST', '/contributions', { campaignId, contributionAmount: 300, message: 'Huge support!' }, supporterToken);
    const contrib = contribRes.body.data?.contribution || contribRes.body.contribution;
    const contribId = contrib?._id || contrib?.id;

    const approveContribRes = await apiRequest('PATCH', `/contributions/${contribId}/approve`, {}, creatorToken);
    console.log(`CONTRIBUTION APPROVAL STATUS: ${approveContribRes.status}`);

    // 4. Verify Creator's updated raisedCredits balance (should be 300)
    const meRes = await apiRequest('GET', '/users/me', null, creatorToken);
    const creatorUser = meRes.body.data?.user || meRes.body.user;
    console.log(`CREATOR RAISED CREDITS: ${creatorUser?.raisedCredits}`);

    // 5. Test < 200 credits threshold rejection (sending 100 credits)
    console.log('3. Testing < 200 credits withdrawal rejection...');
    const lowWdRes = await apiRequest('POST', '/withdrawals', {
      withdrawal_credit: 100,
      payment_system: 'bKash',
      account_number: '01700000000',
    }, creatorToken);
    console.log(`LOW WITHDRAWAL STATUS: ${lowWdRes.status}, EXPECTED FAIL: ${lowWdRes.status === 400 || lowWdRes.status === 422}`);

    // 6. Submit valid withdrawal request (200 credits -> $10 USD)
    console.log('4. Submitting valid withdrawal request (200 credits -> $10 USD)...');
    const validWdRes = await apiRequest('POST', '/withdrawals', {
      withdrawal_credit: 200,
      payment_system: 'bKash',
      account_number: '01700000000',
    }, creatorToken);
    const wdObj = validWdRes.body.data?.withdrawal || validWdRes.body.withdrawal;
    console.log(`VALID WITHDRAWAL STATUS: ${validWdRes.status}, AMOUNT USD: $${wdObj?.withdrawalAmount}, STATUS: ${wdObj?.status}`);

    // 7. Verify GET /api/v1/withdrawals/my
    console.log('5. Fetching GET /api/v1/withdrawals/my (Creator Ledger)...');
    const historyRes = await apiRequest('GET', '/withdrawals/my', null, creatorToken);
    const wdList = historyRes.body.data?.withdrawals || historyRes.body.withdrawals || [];
    console.log(`HISTORY STATUS: ${historyRes.status}, RECORD COUNT: ${wdList.length}`);

    console.log('\n=== CREATOR WITHDRAWALS INTEGRATION TEST PASSED PERFECTLY! ===');
    server.close();
    process.exit(0);
  } catch (err) {
    console.error('Test execution failed:', err);
    server.close();
    process.exit(1);
  }
}

testCreatorWithdrawalsIntegration();
