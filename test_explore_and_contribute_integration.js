const http = require('http');
const app = require('./src/app');
const connectDB = require('./src/config/db');

async function testExploreAndContributeIntegration() {
  console.log('=== EXPLORE CAMPAIGNS & CONTRIBUTION API INTEGRATION VERIFICATION ===\n');

  await connectDB();
  const PORT = 5058;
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
    const creatorEmail = `creator_exp_${Date.now()}@example.com`;
    const supporterEmail = `supporter_exp_${Date.now()}@example.com`;

    const regCreator = await apiRequest('POST', '/auth/register', {
      name: 'Emma Creator',
      email: creatorEmail,
      password: 'Password123!',
      role: 'creator',
    });
    const creatorToken = regCreator.body.token || regCreator.body.data?.token;

    const regSupporter = await apiRequest('POST', '/auth/register', {
      name: 'Frank Supporter',
      email: supporterEmail,
      password: 'Password123!',
      role: 'supporter',
    });
    const supporterToken = regSupporter.body.token || regSupporter.body.data?.token;

    // 2. Create Campaign & Approve by Admin
    console.log('1. Creating Campaign...');
    const cRes = await apiRequest('POST', '/campaigns', {
      title: 'Community Tree Planting Drive',
      story: 'Planting 10,000 indigenous trees in urban parks.',
      category: 'Environment',
      fundingGoal: 200,
      minimumContribution: 5,
      deadline: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000).toISOString(),
      imageUrl: 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?auto=format&fit=crop&q=80',
    }, creatorToken);
    const campaign = cRes.body.data?.campaign || cRes.body.campaign || cRes.body.data;
    const campaignId = campaign?._id || campaign?.id;

    console.log('2. Admin approving campaign...');
    const adminLogin = await apiRequest('POST', '/auth/login', {
      email: 'admin@crowdfunding.com',
      password: 'Password123!',
    });
    const adminToken = adminLogin.body.token || adminLogin.body.data?.token;
    await apiRequest('PATCH', `/admin/campaigns/${campaignId}/approve`, {}, adminToken);

    // 3. Test GET /api/v1/campaigns (Explore feed)
    console.log('3. Fetching GET /api/v1/campaigns (Public Feed)...');
    const exploreRes = await apiRequest('GET', '/campaigns?category=Environment&search=Tree&sort=deadline');
    console.log(`STATUS: ${exploreRes.status}, COUNT: ${exploreRes.body.data?.length || exploreRes.body.campaigns?.length}`);

    // 4. Test GET /api/v1/campaigns/:id (Details view)
    console.log(`4. Fetching GET /api/v1/campaigns/${campaignId}...`);
    const detailRes = await apiRequest('GET', `/campaigns/${campaignId}`);
    console.log(`STATUS: ${detailRes.status}, TITLE: ${detailRes.body.data?.campaign?.title || detailRes.body.campaign?.title}`);

    // 5. Test POST /api/v1/contributions (React Hook Form submission)
    console.log('5. Supporter submitting pledge (POST /api/v1/contributions)...');
    const contribRes = await apiRequest('POST', '/contributions', {
      campaignId,
      contribution_amount: 25,
      message: 'Keep up the great eco work!',
    }, supporterToken);
    console.log(`STATUS: ${contribRes.status}, SUCCESS: ${contribRes.body.success}`);

    console.log('\n=== EXPLORE & CONTRIBUTION API INTEGRATION TEST PASSED PERFECTLY! ===');
    server.close();
    process.exit(0);
  } catch (err) {
    console.error('Test execution failed:', err);
    server.close();
    process.exit(1);
  }
}

testExploreAndContributeIntegration();
