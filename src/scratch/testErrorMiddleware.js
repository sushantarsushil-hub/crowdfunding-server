const dotenv = require('dotenv');
dotenv.config();

const connectDB = require('../config/db');
const AppError = require('../utils/AppError');
const mongoose = require('mongoose');

// Simulate the error handler in isolation
const globalErrorHandler = require('../middlewares/errorMiddleware');

// Mock Express res object
function mockRes() {
  const res = {};
  res.statusCode = null;
  res.body = null;
  res.status = function (code) { res.statusCode = code; return res; };
  res.json = function (data) { res.body = data; return res; };
  return res;
}

function mockReq(method = 'GET', url = '/test') {
  return { method, originalUrl: url };
}

async function testErrorMiddleware() {
  console.log('🧪 Starting Centralized Error Handling Middleware Test...');
  await connectDB();

  // Save original NODE_ENV
  const originalEnv = process.env.NODE_ENV;

  // ---------- 1) Test AppError (400 Bad Request) ----------
  const res1 = mockRes();
  const err400 = new AppError('Missing required field: title', 400);
  globalErrorHandler(err400, mockReq(), res1, () => {});
  console.log('✅ 400 AppError:', {
    statusCode: res1.statusCode,
    success: res1.body.success,
    message: res1.body.message,
  });
  if (res1.statusCode !== 400 || res1.body.success !== false) throw new Error('400 handling failed');

  // ---------- 2) Test 401 Unauthorized ----------
  const res2 = mockRes();
  const err401 = new AppError('Authentication required.', 401);
  globalErrorHandler(err401, mockReq(), res2, () => {});
  console.log('✅ 401 AppError:', { statusCode: res2.statusCode, message: res2.body.message });
  if (res2.statusCode !== 401) throw new Error('401 handling failed');

  // ---------- 3) Test 403 Forbidden ----------
  const res3 = mockRes();
  const err403 = new AppError('Forbidden: Admin access required.', 403);
  globalErrorHandler(err403, mockReq(), res3, () => {});
  console.log('✅ 403 AppError:', { statusCode: res3.statusCode, message: res3.body.message });
  if (res3.statusCode !== 403) throw new Error('403 handling failed');

  // ---------- 4) Test 404 Not Found ----------
  const res4 = mockRes();
  const err404 = new AppError('Campaign not found.', 404);
  globalErrorHandler(err404, mockReq(), res4, () => {});
  console.log('✅ 404 AppError:', { statusCode: res4.statusCode, message: res4.body.message });
  if (res4.statusCode !== 404) throw new Error('404 handling failed');

  // ---------- 5) Test 409 Conflict ----------
  const res5 = mockRes();
  const err409 = new AppError('Duplicate report for this campaign.', 409);
  globalErrorHandler(err409, mockReq(), res5, () => {});
  console.log('✅ 409 AppError:', { statusCode: res5.statusCode, message: res5.body.message });
  if (res5.statusCode !== 409) throw new Error('409 handling failed');

  // ---------- 6) Test 422 Validation Error (express-validator style) ----------
  const res6 = mockRes();
  const err422 = new AppError('Title is required; Category is required', 422);
  err422.errors = [
    { field: 'title', message: 'Title is required' },
    { field: 'category', message: 'Category is required' },
  ];
  globalErrorHandler(err422, mockReq('POST', '/api/campaigns'), res6, () => {});
  console.log('✅ 422 Validation Error:', {
    statusCode: res6.statusCode,
    errors: res6.body.errors,
  });
  if (res6.statusCode !== 422 || res6.body.errors.length !== 2) throw new Error('422 handling failed');

  // ---------- 7) Test Mongoose CastError (invalid ObjectId) ----------
  process.env.NODE_ENV = 'production';
  const res7 = mockRes();
  const castErr = new Error('Cast to ObjectId failed');
  castErr.name = 'CastError';
  castErr.path = '_id';
  castErr.value = 'not-a-valid-id';
  globalErrorHandler(castErr, mockReq(), res7, () => {});
  console.log('✅ Mongoose CastError (production):', {
    statusCode: res7.statusCode,
    message: res7.body.message,
    hasNoStack: !res7.body.error?.stack,
  });
  if (res7.statusCode !== 400 || res7.body.message.includes('stack')) throw new Error('CastError handling failed');

  // ---------- 8) Test Mongoose Duplicate Key Error ----------
  const res8 = mockRes();
  const dupErr = new Error('E11000 duplicate key error');
  dupErr.code = 11000;
  dupErr.keyValue = { email: 'test@example.com' };
  globalErrorHandler(dupErr, mockReq(), res8, () => {});
  console.log('✅ Mongoose Duplicate Key (production):', {
    statusCode: res8.statusCode,
    message: res8.body.message,
  });
  if (res8.statusCode !== 409) throw new Error('Duplicate key handling failed');

  // ---------- 9) Test Mongoose ValidationError ----------
  const res9 = mockRes();
  const valErr = new mongoose.Error.ValidationError();
  valErr.errors = {
    title: new mongoose.Error.ValidatorError({ message: 'Title must be at least 5 characters', path: 'title', value: 'Hi' }),
  };
  globalErrorHandler(valErr, mockReq(), res9, () => {});
  console.log('✅ Mongoose ValidationError (production):', {
    statusCode: res9.statusCode,
    message: res9.body.message,
    errors: res9.body.errors,
  });
  if (res9.statusCode !== 422) throw new Error('Mongoose ValidationError handling failed');

  // ---------- 10) Test JWT Invalid Token ----------
  const res10 = mockRes();
  const jwtErr = new Error('jwt malformed');
  jwtErr.name = 'JsonWebTokenError';
  globalErrorHandler(jwtErr, mockReq(), res10, () => {});
  console.log('✅ JWT Invalid Token (production):', {
    statusCode: res10.statusCode,
    message: res10.body.message,
  });
  if (res10.statusCode !== 401 || res10.body.message.includes('malformed')) throw new Error('JWT error handling failed');

  // ---------- 11) Test JWT Expired Token ----------
  const res11 = mockRes();
  const jwtExpErr = new Error('jwt expired');
  jwtExpErr.name = 'TokenExpiredError';
  globalErrorHandler(jwtExpErr, mockReq(), res11, () => {});
  console.log('✅ JWT Expired Token (production):', {
    statusCode: res11.statusCode,
    message: res11.body.message,
  });
  if (res11.statusCode !== 401) throw new Error('JWT expired handling failed');

  // ---------- 12) Test Stripe Error ----------
  const res12 = mockRes();
  const stripeErr = new Error('Your card was declined');
  stripeErr.type = 'StripeCardError';
  stripeErr.statusCode = 402;
  globalErrorHandler(stripeErr, mockReq(), res12, () => {});
  console.log('✅ Stripe Error (production):', {
    statusCode: res12.statusCode,
    message: res12.body.message,
    noRawDetails: !res12.body.message.includes('declined'),
  });
  if (res12.statusCode !== 402) throw new Error('Stripe error handling failed');

  // ---------- 13) Test Unknown Error (500) - must NOT leak details ----------
  const res13 = mockRes();
  const unknownErr = new Error('ECONNREFUSED 127.0.0.1:27017 some internal secret');
  globalErrorHandler(unknownErr, mockReq(), res13, () => {});
  console.log('✅ Unknown 500 Error (production):', {
    statusCode: res13.statusCode,
    message: res13.body.message,
    noLeak: !res13.body.message.includes('ECONNREFUSED') && !res13.body.message.includes('secret'),
  });
  if (res13.statusCode !== 500 || res13.body.message.includes('ECONNREFUSED')) throw new Error('500 leak detected!');

  // ---------- 14) Test 429 Rate Limit (simulated) ----------
  const res14 = mockRes();
  const rateLimitErr = new AppError('Too many requests from this IP, please try again in 15 minutes!', 429);
  globalErrorHandler(rateLimitErr, mockReq(), res14, () => {});
  console.log('✅ 429 Rate Limit:', { statusCode: res14.statusCode, message: res14.body.message });
  if (res14.statusCode !== 429) throw new Error('429 handling failed');

  // ---------- 15) Test Development Mode shows stack ----------
  process.env.NODE_ENV = 'development';
  const res15 = mockRes();
  const devErr = new AppError('Dev debug error', 500);
  globalErrorHandler(devErr, mockReq(), res15, () => {});
  console.log('✅ Development Mode Includes Stack:', {
    hasStack: !!res15.body.error?.stack,
    success: res15.body.success,
  });
  if (!res15.body.error?.stack) throw new Error('Dev mode should expose stack!');

  // Restore env
  process.env.NODE_ENV = originalEnv;

  console.log('🎉 Centralized Error Handling Middleware Verification Completed Successfully!');
  process.exit(0);
}

testErrorMiddleware().catch((err) => {
  console.error('💥 Error Middleware Test Failed:', err);
  process.exit(1);
});
