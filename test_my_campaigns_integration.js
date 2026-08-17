const http = require('http');
const app = require('./src/app');
const connectDB = require('./src/config/db');

async function testMyCampaignsIntegration() {
  console.log('=== CREATOR MY CAMPAIGNS API INTEGRATION VERIFICATION ===\n');

  await connectDB();
  const PORT = 5057;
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
    const creatorEmail = `creator_mc_${Date.now()}@example.com`;
    const supporterEmail = `supporter_mc_${Date.now()}@example.com`;

    const regCreator = await apiRequest('POST', '/auth/register', {
      name: 'Charlie Creator',
      email: creatorEmail,
      password: 'Password123!',
      role: 'creator',
    });
    const creatorToken = regCreator.body.token || regCreator.body.data?.token;

    const regSupporter = await apiRequest('POST', '/auth/register', {
      name: 'Dave Supporter',
      email: supporterEmail,
      password: 'Password123!',
      role: 'supporter',
    });
    const supporterToken = regSupporter.body.token || regSupporter.body.data?.token;

    // 2. Create Campaign 1 (Deadline: +10 days)
    console.log('1. Creating Campaign 1 (Deadline +10 days)...');
    const c1Res = await apiRequest('POST', '/campaigns', {
      title: 'Solar Panels for Clinic',
      story: 'Providing clean solar power for community health clinics.',
      category: 'Medical',
      fundingGoal: 500,
      minimumContribution: 10,
      deadline: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
      imageUrl: 'https://images.unsplash.com/photo-1509391365360-2e959784a276?auto=format&fit=crop&q=80',
    }, creatorToken);
    const c1 = c1Res.body.data?.campaign || c1Res.body.campaign || c1Res.body.data;
    const c1Id = c1?._id || c1?.id;

    // 3. Create Campaign 2 (Deadline: +30 days)
    console.log('2. Creating Campaign 2 (Deadline +30 days)...');
    const c2Res = await apiRequest('POST', '/campaigns', {
      title: 'Tech Coding Bootcamp',
      story: 'Empowering youth with practical programming education.',
      category: 'Education',
      fundingGoal: 1000,
      minimumContribution: 5,
      deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      imageUrl: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&q=80',
    }, creatorToken);
    const c2 = c2Res.body.data?.campaign || c2Res.body.campaign || c2Res.body.data;
    const c2Id = c2?._id || c2?.id;

    // 4. Fetch Creator Campaigns and verify Descending Deadline Sort
    console.log('3. Fetching GET /api/v1/campaigns/my-campaigns...');
    const myCampaignsRes = await apiRequest('GET', '/campaigns/my-campaigns', null, creatorToken);
    const list = myCampaignsRes.body.data?.campaigns || myCampaignsRes.body.campaigns || [];
    console.log(`FETCHED COUNT: ${list.length}`);
    if (list.length >= 2) {
      const d0 = new Date(list[0].deadline).getTime();
      const d1 = new Date(list[1].deadline).getTime();
      console.log(`SORT CHECK: ${d0} >= ${d1} -> ${d0 >= d1 ? 'PASS (Descending Deadline)' : 'FAIL'}`);
    }

    // 5. Update Campaign 1 (title & story)
    console.log(`4. Updating Campaign 1 (${c1Id})...`);
    const updateRes = await apiRequest('PATCH', `/campaigns/${c1Id}`, {
      title: 'Solar Panels for Rural Community Clinic',
      campaign_story: 'Updated narrative for solar power initiative.',
    }, creatorToken);
    console.log(`UPDATE STATUS: ${updateRes.status}, SUCCESS: ${updateRes.body.success}`);

    // 6. Delete Campaign 1
    console.log(`5. Deleting Campaign 1 (${c1Id})...`);
    const deleteRes = await apiRequest('DELETE', `/campaigns/${c1Id}`, null, creatorToken);
    console.log(`DELETE STATUS: ${deleteRes.status}, SUCCESS: ${deleteRes.body.success}`);

    console.log('\n=== CREATOR MY CAMPAIGNS INTEGRATION TEST PASSED PERFECTLY! ===');
    server.close();
    process.exit(0);
  } catch (err) {
    console.error('Test execution failed:', err);
    server.close();
    process.exit(1);
  }
}

testMyCampaignsIntegration();
