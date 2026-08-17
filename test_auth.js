const http = require('http');

function makeRequest(options, body) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        resolve({ statusCode: res.statusCode, body: data });
      });
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function testAuth() {
  let passed = 0;
  let failed = 0;
  
  try {
    // Test 1: Registration with supporter role
    console.log('Test 1: Registration with supporter role');
    const res1 = await makeRequest({
      hostname: 'localhost', port: 5000, path: '/api/auth/register', method: 'POST',
    }, JSON.stringify({ name: 'Test User', email: 'test1@example.com', password: 'StrongPass123', role: 'supporter' }));
    console.log('  Status:', res1.statusCode, 'Body:', res1.body.substring(0, 100));
    if (res1.statusCode === 201) { passed++; } else { failed++; }

    // Test 2: Duplicate email registration
    console.log('Test 2: Duplicate email registration');
    const res2 = await makeRequest({
      hostname: 'localhost', port: 5000, path: '/api/auth/register', method: 'POST',
    }, JSON.stringify({ name: 'Test User 2', email: 'test1@example.com', password: 'StrongPass123', role: 'supporter' }));
    console.log('  Status:', res2.statusCode, 'Body:', res2.body.substring(0, 100));
    if (res2.statusCode === 409) { passed++; } else { failed++; }

    // Test 3: Invalid email format
    console.log('Test 3: Invalid email format');
    const res3 = await makeRequest({
      hostname: 'localhost', port: 5000, path: '/api/auth/register', method: 'POST',
    }, JSON.stringify({ name: 'Test User', email: 'invalid-email', password: 'StrongPass123', role: 'supporter' }));
    console.log('  Status:', res3.statusCode, 'Body:', res3.body.substring(0, 100));
    if (res3.statusCode === 422) { passed++; } else { failed++; }

    // Test 4: Weak password (too short - 8 min, so this should pass, let's test 7 chars)
    console.log('Test 4: Weak password (less than 8 chars)');
    const res4 = await makeRequest({
      hostname: 'localhost', port: 5000, path: '/api/auth/register', method: 'POST',
    }, JSON.stringify({ name: 'Test User', email: 'test4@example.com', password: 'weak', role: 'supporter' }));
    console.log('  Status:', res4.statusCode, 'Body:', res4.body.substring(0, 100));
    if (res4.statusCode === 422) { passed++; } else { failed++; }

    // Test 5: Admin role registration (should fail)
    console.log('Test 5: Admin role registration (should fail)');
    const res5 = await makeRequest({
      hostname: 'localhost', port: 5000, path: '/api/auth/register', method: 'POST',
    }, JSON.stringify({ name: 'Test User', email: 'test5@example.com', password: 'StrongPass123', role: 'admin' }));
    console.log('  Status:', res5.statusCode, 'Body:', res5.body.substring(0, 100));
    if (res5.statusCode === 403) { passed++; } else { failed++; }

    // Test 6: Login
    console.log('Test 6: Login');
    const res6 = await makeRequest({
      hostname: 'localhost', port: 5000, path: '/api/auth/login', method: 'POST',
    }, JSON.stringify({ email: 'test1@example.com', password: 'StrongPass123' }));
    console.log('  Status:', res6.statusCode, 'Body:', res6.body.substring(0, 100));
    if (res6.statusCode === 200) { passed++; } else { failed++; }

    // Test 7: Incorrect password
    console.log('Test 7: Incorrect password');
    const res7 = await makeRequest({
      hostname: 'localhost', port: 5000, path: '/api/auth/login', method: 'POST',
    }, JSON.stringify({ email: 'test1@example.com', password: 'WrongPassword' }));
    console.log('  Status:', res7.statusCode, 'Body:', res7.body.substring(0, 100));
    if (res7.statusCode === 401) { passed++; } else { failed++; }

    // Test 8: Google authentication
    console.log('Test 8: Google authentication');
    const res8 = await makeRequest({
      hostname: 'localhost', port: 5000, path: '/api/auth/google', method: 'POST',
    }, JSON.stringify({ idToken: 'mock_google_token_test', role: 'supporter' }));
    console.log('  Status:', res8.statusCode, 'Body:', res8.body.substring(0, 100));
    if (res8.statusCode === 200) { passed++; } else { failed++; }

    // Test 9: Logout
    console.log('Test 9: Logout');
    const res9 = await makeRequest({
      hostname: 'localhost', port: 5000, path: '/api/auth/logout', method: 'POST',
    }, JSON.stringify({}));
    console.log('  Status:', res9.statusCode, 'Body:', res9.body.substring(0, 100));
    if (res9.statusCode === 200) { passed++; } else { failed++; }

    // Test 10: Protected me endpoint without token
    console.log('Test 10: Protected me endpoint without token');
    const res10 = await makeRequest({
      hostname: 'localhost', port: 5000, path: '/api/auth/me', method: 'GET',
    });
    console.log('  Status:', res10.statusCode, 'Body:', res10.body.substring(0, 100));
    if (res10.statusCode === 401) { passed++; } else { failed++; }

    console.log(`\nAuth Tests: ${passed} passed, ${failed} failed`);
  } catch (err) {
    console.error('Test error:', err.message);
  }
}

testAuth();