const express = require('express');
const {
  getMyNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} = require('../controllers/notificationController');
const { protect } = require('../middlewares/authMiddleware');

const router = express.Router();

// Enforce authentication for all notification routes
router.use(protect);

/**
 * @route   GET /api/v1/notifications
 * @desc    Get paginated notifications for logged-in user (sorted newest first)
 * @access  Private (Authenticated User)
 */
router.get('/', getMyNotifications);

/**
 * @route   PATCH /api/v1/notifications/read-all
 * @desc    Mark all notifications for logged-in user as read
 * @access  Private (Authenticated User)
 */
router.patch('/read-all', markAllNotificationsAsRead);

/**
 * @route   PATCH /api/v1/notifications/:id/read
 * @desc    Mark single notification as read
 * @access  Private (Authenticated User)
 */
router.patch('/:id/read', markNotificationAsRead);

module.exports = router;
