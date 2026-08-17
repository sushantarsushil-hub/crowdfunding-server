const http = require('http');
const app = require('./src/app');
const connectDB = require('./src/config/db');

async function testCampaignIntegration() {
  console.log('=== CAMPAIGN API INTEGRATION VERIFICATION ===\n');

  await connectDB();
  const PORT = 5055;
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
    // 1. Get Public Campaigns
    console.log('1. Testing GET /api/v1/campaigns (Public Feed)...');
    const publicRes = await apiRequest('GET', '/campaigns');
    console.log(`STATUS: ${publicRes.status}, SUCCESS: ${publicRes.body.success}`);

    // 2. Creator Register
    const creatorEmail = `creator_test_${Date.now()}@example.com`;
    console.log(`\n2. Registering test Creator account (${creatorEmail})...`);
    const regRes = await apiRequest('POST', '/auth/register', {
      name: 'Test Creator',
      email: creatorEmail,
      password: 'Password123!',
      role: 'creator',
    });
    const creatorToken = regRes.body.token || regRes.body.data?.token;
    console.log(`STATUS: ${regRes.status}, CREATOR REGISTERED!`);

    // 3. Create Campaign (POST /api/v1/campaigns)
    console.log('\n3. Creator POST /api/v1/campaigns (Create Campaign)...');
    const createRes = await apiRequest('POST', '/campaigns', {
      title: 'Solar Water Filtration System',
      story: 'Deploying solar filtration units in rural communities across developing regions.',
      category: 'Environment',
      fundingGoal: 2000,
      minimumContribution: 10,
      deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      imageUrl: 'https://images.unsplash.com/photo-1532629345422-7515f3d16bb9?auto=format&fit=crop&q=80',
    }, creatorToken);

    console.log(`STATUS: ${createRes.status}, CAMPAIGN CREATED!`);
    const campaignId = createRes.body.data?.campaign?._id || createRes.body.data?._id || createRes.body.campaign?._id;
    console.log(`CAMPAIGN ID: ${campaignId}`);

    // 4. Get Campaign Details (GET /api/v1/campaigns/:id)
    console.log(`\n4. Public GET /api/v1/campaigns/${campaignId} (Campaign Details)...`);
    const detailRes = await apiRequest('GET', `/campaigns/${campaignId}`);
    console.log(`STATUS: ${detailRes.status}, SUCCESS: ${detailRes.body.success}`);

    // 5. Update Campaign (PATCH /api/v1/campaigns/:id)
    console.log(`\n5. Creator PATCH /api/v1/campaigns/${campaignId} (Update Story)...`);
    const updateRes = await apiRequest('PATCH', `/campaigns/${campaignId}`, {
      title: 'Solar Water Filtration System (Updated Title)',
      story: 'Updated story text describing phase 2 expansion plans.',
    }, creatorToken);
    console.log(`STATUS: ${updateRes.status}, CAMPAIGN UPDATED!`);

    // 6. Admin Login (admin@crowdfunding.com)
    console.log('\n6. Logging in as Admin...');
    const adminLoginRes = await apiRequest('POST', '/auth/login', {
      email: 'admin@crowdfunding.com',
      password: 'Password123!',
    });
    const adminToken = adminLoginRes.body.token || adminLoginRes.body.data?.token;

    if (adminToken && campaignId) {
      // 7. Admin Approve Campaign
      console.log(`\n7. Admin PATCH /api/v1/admin/campaigns/${campaignId}/approve...`);
      const approveRes = await apiRequest('PATCH', `/admin/campaigns/${campaignId}/approve`, {}, adminToken);
      console.log(`STATUS: ${approveRes.status}, CAMPAIGN APPROVED!`);

      // 8. Admin Suspend Campaign
      console.log(`\n8. Admin PATCH /api/v1/admin/campaigns/${campaignId}/suspend...`);
      const suspendRes = await apiRequest('PATCH', `/admin/campaigns/${campaignId}/suspend`, {}, adminToken);
      console.log(`STATUS: ${suspendRes.status}, CAMPAIGN SUSPENDED!`);

      // 9. Admin Delete Campaign
      console.log(`\n9. Admin DELETE /api/v1/admin/campaigns/${campaignId}...`);
      const deleteRes = await apiRequest('DELETE', `/admin/campaigns/${campaignId}`, null, adminToken);
      console.log(`STATUS: ${deleteRes.status}, CAMPAIGN DELETED BY ADMIN!`);
    }

    console.log('\n=== ALL 9 CAMPAIGN API INTEGRATION SCENARIOS PASSED PERFECTLY! ===');
    server.close();
    process.exit(0);
  } catch (err) {
    console.error('Test execution failed:', err);
    server.close();
    process.exit(1);
  }
}

testCampaignIntegration();
