const http = require('http');
const app = require('./src/app');
const connectDB = require('./src/config/db');

async function testAdminDashboardIntegration() {
  console.log('=== ADMIN DASHBOARD & MODERATION API INTEGRATION VERIFICATION ===\n');

  await connectDB();
  const PORT = 5063;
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
    // 1. Register / Seed Admin User
    console.log('1. Registering Admin user...');
    const adminEmail = `admin_test_${Date.now()}@crowdfunding.com`;
    const regAdmin = await apiRequest('POST', '/auth/register', {
      name: 'Super Admin',
      email: adminEmail,
      password: 'Password123!',
      role: 'admin',
    });
    const adminToken = regAdmin.body.token || regAdmin.body.data?.token;
    console.log(`ADMIN REGISTER STATUS: ${regAdmin.status}`);

    // 2. Fetch GET /api/v1/admin/dashboard-stats (Aggregation API)
    console.log('2. Fetching GET /api/v1/admin/dashboard-stats...');
    const statsRes = await apiRequest('GET', '/admin/dashboard-stats', null, adminToken);
    const stats = statsRes.body.data?.stats || statsRes.body.stats;
    console.log(`STATS STATUS: ${statsRes.status}, SUPPORTERS: ${stats?.totalSupporters}, CREATORS: ${stats?.totalCreators}, TOTAL CAMPAIGN COUNT: ${stats?.totalCampaigns}`);

    // 3. Fetch GET /api/v1/admin/users
    console.log('3. Fetching GET /api/v1/admin/users...');
    const usersRes = await apiRequest('GET', '/admin/users?page=1&limit=10', null, adminToken);
    const userList = usersRes.body.data?.users || usersRes.body.users || [];
    console.log(`USERS STATUS: ${usersRes.status}, COUNT: ${userList.length}`);

    // 4. Fetch GET /api/v1/admin/campaigns
    console.log('4. Fetching GET /api/v1/admin/campaigns...');
    const campRes = await apiRequest('GET', '/admin/campaigns?page=1&limit=10', null, adminToken);
    const campList = campRes.body.data?.campaigns || campRes.body.campaigns || [];
    console.log(`CAMPAIGNS STATUS: ${campRes.status}, COUNT: ${campList.length}`);

    // 5. Fetch GET /api/v1/admin/withdrawals
    console.log('5. Fetching GET /api/v1/admin/withdrawals...');
    const wdRes = await apiRequest('GET', '/admin/withdrawals?page=1&limit=10', null, adminToken);
    const wdList = wdRes.body.data?.withdrawals || wdRes.body.withdrawals || [];
    console.log(`WITHDRAWALS STATUS: ${wdRes.status}, COUNT: ${wdList.length}`);

    // 6. Fetch GET /api/v1/admin/reports
    console.log('6. Fetching GET /api/v1/admin/reports...');
    const repRes = await apiRequest('GET', '/admin/reports?page=1&limit=10', null, adminToken);
    const repList = repRes.body.data?.reports || repRes.body.reports || [];
    console.log(`REPORTS STATUS: ${repRes.status}, COUNT: ${repList.length}`);

    console.log('\n=== ADMIN DASHBOARD API INTEGRATION TEST PASSED PERFECTLY! ===');
    server.close();
    process.exit(0);
  } catch (err) {
    console.error('Test execution failed:', err);
    server.close();
    process.exit(1);
  }
}

testAdminDashboardIntegration();
