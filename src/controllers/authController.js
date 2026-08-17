const authService = require('../services/authService');
const catchAsync = require('../utils/catchAsync');
const { sendSuccess } = require('../utils/responseHandler');

/**
 * Helper to set production-ready HTTP-Only JWT cookie
 */
const setJwtCookie = (res, token) => {
  if (!token) return;
  res.cookie('jwt', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });
};

/**
 * Controller orchestrating Better Auth & JWT API authentication endpoints.
 */

// POST /api/v1/auth/register
const register = catchAsync(async (req, res) => {
  const { name, email, password, role, photoUrl } = req.body;
  const result = await authService.registerUser({ name, email, password, role, photoUrl });
  setJwtCookie(res, result.token);
  return sendSuccess(res, 201, 'User registered successfully', result);
});

// POST /api/v1/auth/login
const login = catchAsync(async (req, res) => {
  const { email, password } = req.body;
  const result = await authService.loginUser({ email, password });
  setJwtCookie(res, result.token);
  return sendSuccess(res, 200, 'Login successful', result);
});

// POST /api/v1/auth/google
const googleAuth = catchAsync(async (req, res) => {
  const { idToken, role } = req.body;
  const result = await authService.googleAuth({ idToken, role });
  setJwtCookie(res, result.token);
  return sendSuccess(res, 200, 'Google authentication successful', result);
});

// GET /api/v1/auth/me (Session Retrieval / Current User Profile)
const getMe = catchAsync(async (req, res) => {
  const user = await authService.getCurrentUser(req.user._id || req.user.id);
  return sendSuccess(res, 200, 'User profile retrieved successfully', { user });
});

// POST /api/v1/auth/logout
const logout = catchAsync(async (req, res) => {
  res.clearCookie('jwt', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  });
  return sendSuccess(res, 200, 'Logged out successfully');
});

module.exports = {
  register,
  login,
  googleAuth,
  getMe,
  logout,
};
