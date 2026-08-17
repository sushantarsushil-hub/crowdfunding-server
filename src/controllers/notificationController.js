const NotificationService = require('../services/notificationService');
const catchAsync = require('../utils/catchAsync');
const { sendSuccess } = require('../utils/responseHandler');

/**
 * Controller for User Notification Endpoints
 */

// GET /api/v1/notifications - Get paginated notifications for logged-in user (sorted newest first)
const getMyNotifications = catchAsync(async (req, res) => {
  const { page = 1, limit = 10, unreadOnly } = req.query;
  const result = await NotificationService.getUserNotifications(req.user.id, {
    page: Number(page),
    limit: Number(limit),
    unreadOnly: unreadOnly === 'true',
  });

  return sendSuccess(res, 200, 'User notifications retrieved successfully', { notifications: result.notifications }, result.pagination);
});

// PATCH /api/v1/notifications/:id/read - Mark single notification as read
const markNotificationAsRead = catchAsync(async (req, res) => {
  const notification = await NotificationService.markAsRead(req.params.id, req.user.id);
  return sendSuccess(res, 200, 'Notification marked as read successfully', { notification });
});

// PATCH /api/v1/notifications/read-all - Mark all notifications for logged-in user as read
const markAllNotificationsAsRead = catchAsync(async (req, res) => {
  const result = await NotificationService.markAllAsRead(req.user.id);
  return sendSuccess(res, 200, 'All notifications marked as read successfully', result);
});

module.exports = {
  getMyNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
};
