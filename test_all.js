(async () => {
  const http = require('http');
  const mongoose = require('mongoose');
  const { MongoMemoryServer } = require('mongodb-memory-server');

  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();

  await mongoose.connect(uri);
  console.log('MongoDB connected');

  const app = require('./src/app');

  const server = app.listen(5000, () => {
    console.log('Server running on port 5000');

    const makeRequest = async (path, bodyObj) => {
      const body = JSON.stringify(bodyObj);
      const options = {
        hostname: 'localhost',
        port: 5000,
        path: path,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body)
        }
      };
      return new Promise((resolve, reject) => {
        const req = http.request(options, (res) => {
          let data = '';
          res.on('data', (chunk) => { data += chunk; });
          res.on('end', () => {
            resolve({ statusCode: res.statusCode, body: data });
          });
        });
        req.on('error', reject);
        req.write(body);
        req.end();
      });
    };

    const makeGetRequest = async (path) => {
      const options = {
        hostname: 'localhost',
        port: 5000,
        path: path,
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        }
      };
      return new Promise((resolve, reject) => {
        const req = http.request(options, (res) => {
          let data = '';
          res.on('data', (chunk) => { data += chunk; });
          res.on('end', () => {
            resolve({ statusCode: res.statusCode, body: data });
          });
        });
        req.on('error', reject);
        req.end();
      });
    };

    const tests = [];
    let passed = 0;
    let failed = 0;

    function addTest(name, fn) {
      tests.push({ name, fn });
    }

    function runNext(index) {
      if (index >= tests.length) {
        console.log(`\nResults: ${passed} passed, ${failed} failed`);
        server.close();
        mongoose.connection.close();
        process.exit(failed > 0 ? 1 : 0);
        return;
      }

      const { name, fn } = tests[index];
      fn().then(() => {
        passed++;
        console.log(`PASS: ${name}`);
        runNext(index + 1);
      }).catch((e) => {
        failed++;
        console.log(`FAIL: ${name} - ${e.message}`);
        runNext(index + 1);
      });
    }

    // Test 1: Registration with supporter role
    addTest('Registration with supporter role', async () => {
      const res = await makeRequest('/api/auth/register', { name: 'Test User', email: 'test1@example.com', password: 'StrongPass123', role: 'supporter' });
      if (res.statusCode !== 201) throw new Error(`Expected 201, got ${res.statusCode}`);
    });

    // Test 2: Duplicate email registration
    addTest('Duplicate email registration', async () => {
      const res = await makeRequest('/api/auth/register', { name: 'Test User 2', email: 'test1@example.com', password: 'StrongPass123', role: 'supporter' });
      if (res.statusCode !== 409) throw new Error(`Expected 409, got ${res.statusCode}`);
    });

    // Test 3: Invalid email format
    addTest('Invalid email format', async () => {
      const res = await makeRequest('/api/auth/register', { name: 'Test User', email: 'invalid', password: 'StrongPass123', role: 'supporter' });
      if (res.statusCode !== 422) throw new Error(`Expected 422, got ${res.statusCode}`);
    });

    // Test 4: Weak password (too short - less than 8 chars)
    addTest('Weak password (less than 8 chars)', async () => {
      const res = await makeRequest('/api/auth/register', { name: 'Test User', email: 'test4@example.com', password: 'weak', role: 'supporter' });
      if (res.statusCode !== 422) throw new Error(`Expected 422, got ${res.statusCode}`);
    });

    // Test 5: Admin role registration rejected by validator
    addTest('Admin role registration rejected by validator', async () => {
      const res = await makeRequest('/api/auth/register', { name: 'Test User', email: 'test5@example.com', password: 'StrongPass123', role: 'admin' });
      if (res.statusCode !== 422) throw new Error(`Expected 422, got ${res.statusCode}`);
    });

    // Test 6: Login with correct credentials
    addTest('Login with correct credentials', async () => {
      const res = await makeRequest('/api/auth/login', { email: 'test1@example.com', password: 'StrongPass123' });
      if (res.statusCode !== 200) throw new Error(`Expected 200, got ${res.statusCode}`);
    });

    // Test 7: Login with incorrect password
    addTest('Login with incorrect password', async () => {
      const res = await makeRequest('/api/auth/login', { email: 'test1@example.com', password: 'WrongPassword' });
      if (res.statusCode !== 401) throw new Error(`Expected 401, got ${res.statusCode}`);
    });

    // Test 8: Google authentication
    addTest('Google authentication', async () => {
      const res = await makeRequest('/api/auth/google', { idToken: 'mock_google_token_test', role: 'supporter' });
      if (res.statusCode !== 200) throw new Error(`Expected 200, got ${res.statusCode}`);
    });

    // Test 9: Logout
    addTest('Logout', async () => {
      const res = await makeRequest('/api/auth/logout', {});
      if (res.statusCode !== 200) throw new Error(`Expected 200, got ${res.statusCode}`);
    });

    // Test 10: Protected me endpoint returns 401 without token
    addTest('Protected me endpoint returns 401 without token', async () => {
      const res = await makeGetRequest('/api/auth/me');
      if (res.statusCode !== 401) throw new Error(`Expected 401, got ${res.statusCode}`);
    });

    runNext(0);
  });
})();