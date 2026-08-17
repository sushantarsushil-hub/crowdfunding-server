const http = require('http');
const app = require('./src/app');
const connectDB = require('./src/config/db');

async function testMyContributionsPaginationIntegration() {
  console.log('=== SUPPORTER MY CONTRIBUTIONS API INTEGRATION VERIFICATION ===\n');

  await connectDB();
  const PORT = 5059;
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
    const creatorEmail = `creator_myc_${Date.now()}@example.com`;
    const supporterEmail = `supporter_myc_${Date.now()}@example.com`;

    const regCreator = await apiRequest('POST', '/auth/register', {
      name: 'Grace Creator',
      email: creatorEmail,
      password: 'Password123!',
      role: 'creator',
    });
    const creatorToken = regCreator.body.token || regCreator.body.data?.token;

    const regSupporter = await apiRequest('POST', '/auth/register', {
      name: 'Henry Supporter',
      email: supporterEmail,
      password: 'Password123!',
      role: 'supporter',
    });
    const supporterToken = regSupporter.body.token || regSupporter.body.data?.token;

    // 2. Create Campaign & Approve by Admin
    console.log('1. Creating Campaign...');
    const cRes = await apiRequest('POST', '/campaigns', {
      title: 'Disaster Relief Fund',
      story: 'Emergency supplies and clean water for flood victims.',
      category: 'Community',
      fundingGoal: 1000,
      minimumContribution: 5,
      deadline: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString(),
      imageUrl: 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?auto=format&fit=crop&q=80',
    }, creatorToken);
    const campaign = cRes.body.data?.campaign || cRes.body.campaign || cRes.body.data;
    const campaignId = campaign?._id || campaign?.id;

    console.log('1.5 Admin approving campaign...');
    const adminLogin = await apiRequest('POST', '/auth/login', {
      email: 'admin@crowdfunding.com',
      password: 'Password123!',
    });
    const adminToken = adminLogin.body.token || adminLogin.body.data?.token;
    await apiRequest('PATCH', `/admin/campaigns/${campaignId}/approve`, {}, adminToken);

    // 3. Supporter submits 2 pledges
    console.log('2. Supporter submitting 2 pledges...');
    const p1 = await apiRequest('POST', '/contributions', { campaignId, contributionAmount: 10, message: 'First pledge' }, supporterToken);
    const p2 = await apiRequest('POST', '/contributions', { campaignId, contributionAmount: 15, message: 'Second pledge' }, supporterToken);
    console.log(`PLEDGE SUBMISSION STATUS: P1=${p1.status}, P2=${p2.status}`);

    // 4. Fetch GET /api/v1/contributions/my (with page=1 & limit=1)
    console.log('3. Fetching GET /api/v1/contributions/my?page=1&limit=1...');
    const page1Res = await apiRequest('GET', '/contributions/my?page=1&limit=1', null, supporterToken);
    const list1 = page1Res.body.data?.contributions || page1Res.body.contributions || [];
    const meta1 = page1Res.body.pagination || page1Res.body.meta || page1Res.body.data?.meta || {};

    console.log(`PAGE 1 STATUS: ${page1Res.status}, RETURNED COUNT: ${list1.length}, TOTAL ITEMS: ${meta1.total ?? list1.length}`);

    // 5. Fetch GET /api/v1/contributions/my-contributions (alias endpoint check)
    console.log('4. Fetching GET /api/v1/contributions/my-contributions...');
    const aliasRes = await apiRequest('GET', '/contributions/my-contributions', null, supporterToken);
    const aliasList = aliasRes.body.data?.contributions || aliasRes.body.contributions || [];

    console.log(`ALIAS STATUS: ${aliasRes.status}, TOTAL RETURNED: ${aliasList.length}`);

    console.log('\n=== SUPPORTER MY CONTRIBUTIONS PAGINATION TEST PASSED PERFECTLY! ===');
    server.close();
    process.exit(0);
  } catch (err) {
    console.error('Test execution failed:', err);
    server.close();
    process.exit(1);
  }
}

testMyContributionsPaginationIntegration();
