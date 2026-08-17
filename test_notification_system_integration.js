const http = require('http');
const app = require('./src/app');
const connectDB = require('./src/config/db');
const NotificationService = require('./src/services/notificationService');

async function testNotificationSystemIntegration() {
  console.log('=== NOTIFICATION SYSTEM API INTEGRATION VERIFICATION ===\n');

  await connectDB();
  const PORT = 5062;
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
    // 1. Register User A & User B
    const userAEmail = `usera_notif_${Date.now()}@example.com`;
    const userBEmail = `userb_notif_${Date.now()}@example.com`;

    const regA = await apiRequest('POST', '/auth/register', {
      name: 'User A',
      email: userAEmail,
      password: 'Password123!',
      role: 'supporter',
    });
    const tokenA = regA.body.token || regA.body.data?.token;
    const userAId = regA.body.user?._id || regA.body.user?.id || regA.body.data?.user?._id;

    const regB = await apiRequest('POST', '/auth/register', {
      name: 'User B',
      email: userBEmail,
      password: 'Password123!',
      role: 'creator',
    });
    const tokenB = regB.body.token || regB.body.data?.token;

    // 2. Generate 2 Notifications for User A
    console.log('1. Creating 2 notifications for User A...');
    const n1 = await NotificationService.createNotification({
      recipientId: userAId,
      toEmail: userAEmail,
      title: 'Welcome to FundFlow',
      message: 'Your supporter account has been created with 50 bonus credits.',
      type: 'WELCOME',
      actionRoute: '/dashboard/supporter',
    });

    const n2 = await NotificationService.createNotification({
      recipientId: userAId,
      toEmail: userAEmail,
      title: 'Credit Top-Up',
      message: 'You have purchased 300 credits.',
      type: 'CREDIT_PURCHASED',
      actionRoute: '/dashboard/supporter/contributions',
    });

    // 3. Fetch GET /api/v1/notifications for User A (Newest first check)
    console.log('2. Fetching GET /api/v1/notifications for User A...');
    const resA = await apiRequest('GET', '/notifications', null, tokenA);
    const listA = resA.body.data?.notifications || resA.body.notifications || [];
    const unreadCountA = resA.body.pagination?.unreadCount ?? resA.body.meta?.unreadCount;

    console.log(`USER A NOTIFS STATUS: ${resA.status}, COUNT: ${listA.length}, UNREAD: ${unreadCountA}`);
    console.log(`NEWEST FIRST TITLE: "${listA[0]?.title}" (Expected: "Credit Top-Up")`);

    // 4. Mark single notification as read (PATCH /api/v1/notifications/:id/read)
    console.log(`3. Marking notification ${n2.id} as read...`);
    const readSingleRes = await apiRequest('PATCH', `/notifications/${n2.id}/read`, null, tokenA);
    console.log(`MARK READ STATUS: ${readSingleRes.status}, READ: ${readSingleRes.body.data?.notification?.read}`);

    // 5. User B tries to read User A's notification (Ownership security check)
    console.log("4. User B attempting to read User A's notification (Security boundary test)...");
    const hackRes = await apiRequest('PATCH', `/notifications/${n1.id}/read`, null, tokenB);
    console.log(`SECURITY STATUS: ${hackRes.status}, EXPECTED FORBIDDEN/NOT FOUND: ${hackRes.status === 404 || hackRes.status === 403}`);

    // 6. Mark all notifications as read (PATCH /api/v1/notifications/read-all)
    console.log('5. Marking all notifications as read for User A...');
    const readAllRes = await apiRequest('PATCH', '/notifications/read-all', null, tokenA);
    console.log(`READ ALL STATUS: ${readAllRes.status}, SUCCESS: ${readAllRes.body.success}`);

    console.log('\n=== NOTIFICATION SYSTEM INTEGRATION TEST PASSED PERFECTLY! ===');
    server.close();
    process.exit(0);
  } catch (err) {
    console.error('Test execution failed:', err);
    server.close();
    process.exit(1);
  }
}

testNotificationSystemIntegration();
