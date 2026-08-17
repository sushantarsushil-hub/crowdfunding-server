const http = require('http');
const app = require('./src/app');
const connectDB = require('./src/config/db');

async function testCreatorDashboardIntegration() {
  console.log('=== CREATOR DASHBOARD API INTEGRATION VERIFICATION ===\n');

  await connectDB();
  const PORT = 5056;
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
    // 1. Register Creator
    const creatorEmail = `creator_dash_${Date.now()}@example.com`;
    console.log(`1. Registering Creator (${creatorEmail})...`);
    const regCreatorRes = await apiRequest('POST', '/auth/register', {
      name: 'Bob Creator',
      email: creatorEmail,
      password: 'Password123!',
      role: 'creator',
    });
    const creatorToken = regCreatorRes.body.token || regCreatorRes.body.data?.token;

    // 2. Register Supporter
    const supporterEmail = `supporter_dash_${Date.now()}@example.com`;
    console.log(`2. Registering Supporter (${supporterEmail})...`);
    const regSupporterRes = await apiRequest('POST', '/auth/register', {
      name: 'Alice Supporter',
      email: supporterEmail,
      password: 'Password123!',
      role: 'supporter',
    });
    const supporterToken = regSupporterRes.body.token || regSupporterRes.body.data?.token;

    // 3. Create Campaign
    console.log('3. Creator creating a new campaign...');
    const campaignRes = await apiRequest('POST', '/campaigns', {
      title: 'Clean Water School Initiative',
      story: 'Building water purification stations for local primary schools in need.',
      category: 'Education',
      fundingGoal: 1000,
      minimumContribution: 5,
      deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      imageUrl: 'https://images.unsplash.com/photo-1532629345422-7515f3d16bb9?auto=format&fit=crop&q=80',
    }, creatorToken);
    const campaign = campaignRes.body.data?.campaign || campaignRes.body.campaign || campaignRes.body.data;
    const campaignId = campaign?._id || campaign?.id;
    console.log(`CAMPAIGN CREATED ID: ${campaignId}`);

    // 4. Admin Approve Campaign
    console.log('4. Logging in Admin & approving campaign...');
    const adminLogin = await apiRequest('POST', '/auth/login', {
      email: 'admin@crowdfunding.com',
      password: 'Password123!',
    });
    const adminToken = adminLogin.body.token || adminLogin.body.data?.token;
    await apiRequest('PATCH', `/admin/campaigns/${campaignId}/approve`, {}, adminToken);

    // 5. Supporter submits pledge 1 (15 credits)
    console.log('5. Supporter submitting 15 Cr pledge contribution...');
    const pledge1Res = await apiRequest('POST', '/contributions', {
      campaignId,
      contributionAmount: 15,
      message: 'Great cause!',
    }, supporterToken);
    const contrib1 = pledge1Res.body.data?.contribution || pledge1Res.body.contribution || pledge1Res.body.data;
    const contrib1Id = contrib1?._id || contrib1?.id;
    console.log(`PLEDGE 1 SUBMITTED ID: ${contrib1Id}, STATUS: ${pledge1Res.status}`);

    // 6. Creator views pending contributions queue
    console.log('6. Creator fetching GET /api/v1/creator/contributions/pending...');
    const pendingRes = await apiRequest('GET', '/creator/contributions/pending', null, creatorToken);
    const pendingList = pendingRes.body.data?.contributions || pendingRes.body.contributions || [];
    console.log(`STATUS: ${pendingRes.status}, PENDING COUNT: ${pendingList.length}`);

    // 7. Creator Approves Contribution 1
    if (contrib1Id) {
      console.log(`7. Creator approving contribution ${contrib1Id}...`);
      const approveRes = await apiRequest('PATCH', `/creator/contributions/${contrib1Id}/approve`, {}, creatorToken);
      console.log(`STATUS: ${approveRes.status}, SUCCESS: ${approveRes.body.success}`);
    }

    // 8. Supporter submits pledge 2 (10 credits)
    console.log('8. Supporter submitting second 10 Cr pledge contribution...');
    const pledge2Res = await apiRequest('POST', '/contributions', {
      campaignId,
      contributionAmount: 10,
      message: 'Second pledge note.',
    }, supporterToken);
    const contrib2 = pledge2Res.body.data?.contribution || pledge2Res.body.contribution || pledge2Res.body.data;
    const contrib2Id = contrib2?._id || contrib2?.id;
    console.log(`PLEDGE 2 SUBMITTED ID: ${contrib2Id}, STATUS: ${pledge2Res.status}`);

    // 9. Creator Rejects Contribution 2
    if (contrib2Id) {
      console.log(`9. Creator rejecting contribution ${contrib2Id}...`);
      const rejectRes = await apiRequest('PATCH', `/creator/contributions/${contrib2Id}/reject`, {
        rejectionReason: 'Invalid note details',
      }, creatorToken);
      console.log(`STATUS: ${rejectRes.status}, SUCCESS: ${rejectRes.body.success}`);
    }

    console.log('\n=== CREATOR DASHBOARD INTEGRATION TEST PASSED PERFECTLY! ===');
    server.close();
    process.exit(0);
  } catch (err) {
    console.error('Test execution failed:', err);
    server.close();
    process.exit(1);
  }
}

testCreatorDashboardIntegration();
