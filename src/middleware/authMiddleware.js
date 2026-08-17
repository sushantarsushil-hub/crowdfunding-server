const { protect, requireAuth, requireRole, requireRoles, authorize } = require('../middlewares/authMiddleware');

module.exports = {
  protect,
  requireAuth,
  requireRole,
  requireRoles,
  authorize,
};
