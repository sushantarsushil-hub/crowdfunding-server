const userService = require('../services/userService');
const catchAsync = require('../utils/catchAsync');
const { sendSuccess } = require('../utils/responseHandler');

/**
 * Controller for User profile and credit query endpoints.
 */

// GET /api/v1/users/me - Get current authenticated user profile
const getMe = catchAsync(async (req, res) => {
  const user = await userService.getUserById(req.user.id);
  return sendSuccess(res, 200, 'User profile retrieved successfully', { user });
});

// PATCH /api/v1/users/me - Update profile (name, photoUrl)
const updateMe = catchAsync(async (req, res) => {
  const user = await userService.updateUserProfile(req.user.id, req.body);
  return sendSuccess(res, 200, 'User profile updated successfully', { user });
});

// GET /api/v1/users/me/credits - Get user credit balance
const getMyCredits = catchAsync(async (req, res) => {
  const user = await userService.getUserById(req.user.id);
  return sendSuccess(res, 200, 'User credits retrieved successfully', {
    credits: user.credits,
    raisedCredits: user.raisedCredits,
    raised_credits: user.raised_credits,
  });
});

module.exports = {
  getMe,
  updateMe,
  getMyCredits,
};
