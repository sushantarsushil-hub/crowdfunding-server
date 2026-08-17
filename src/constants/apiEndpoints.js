/**
 * Centralized API Endpoint Constants for frontend and backend integration.
 */
const API_ENDPOINTS = {
  HEALTH: '/api/health',

  AUTH: {
    REGISTER: '/api/auth/register',
    LOGIN: '/api/auth/login',
    GOOGLE: '/api/auth/google',
    ME: '/api/auth/me',
    LOGOUT: '/api/auth/logout',
  },

  USERS: {
    PROFILE: '/api/users/profile',
    ME: '/api/users/me',
    TRANSACTIONS: '/api/users/transactions',
  },

  CAMPAIGNS: {
    EXPLORE: '/api/campaigns',
    MY_CAMPAIGNS: '/api/campaigns/my',
    CREATE: '/api/campaigns',
    GET_BY_ID: (id) => `/api/campaigns/${id}`,
    UPDATE: (id) => `/api/campaigns/${id}`,
    DELETE: (id) => `/api/campaigns/${id}`,
  },

  CONTRIBUTIONS: {
    CREATE: '/api/contributions',
    MY_CONTRIBUTIONS: '/api/contributions/my',
    GET_BY_ID: (id) => `/api/contributions/${id}`,
  },

  CREATOR: {
    PENDING_CONTRIBUTIONS: '/api/creator/contributions/pending',
    APPROVE_CONTRIBUTION: (id) => `/api/creator/contributions/${id}/approve`,
    REJECT_CONTRIBUTION: (id) => `/api/creator/contributions/${id}/reject`,
  },

  WITHDRAWALS: {
    CREATE: '/api/withdrawals',
    MY_WITHDRAWALS: '/api/withdrawals/my',
  },

  PAYMENTS: {
    CREATE_CHECKOUT_SESSION: '/api/payments/create-checkout-session',
    VERIFY_SESSION: '/api/payments/verify-session',
    WEBHOOK: '/api/payments/webhook',
    MY_PAYMENTS: '/api/payments/my',
  },

  NOTIFICATIONS: {
    GET_ALL: '/api/notifications',
    UNREAD_COUNT: '/api/notifications/unread-count',
    MARK_ALL_READ: '/api/notifications/read-all',
    MARK_READ: (id) => `/api/notifications/${id}/read`,
    DELETE: (id) => `/api/notifications/${id}`,
  },

  REPORTS: {
    CREATE: '/api/reports',
  },

  ADMIN: {
    DASHBOARD_STATS: '/api/admin/dashboard-stats',
    USERS: '/api/admin/users',
    UPDATE_USER_ROLE: (id) => `/api/admin/users/${id}/role`,
    DELETE_USER: (id) => `/api/admin/users/${id}`,
    ALL_CAMPAIGNS: '/api/admin/campaigns',
    PENDING_CAMPAIGNS: '/api/admin/campaigns/pending',
    APPROVE_CAMPAIGN: (id) => `/api/admin/campaigns/${id}/approve`,
    REJECT_CAMPAIGN: (id) => `/api/admin/campaigns/${id}/reject`,
    DELETE_CAMPAIGN: (id) => `/api/admin/campaigns/${id}`,
    ALL_WITHDRAWALS: '/api/admin/withdrawals',
    PENDING_WITHDRAWALS: '/api/admin/withdrawals/pending',
    APPROVE_WITHDRAWAL: (id) => `/api/admin/withdrawals/${id}/approve`,
    REJECT_WITHDRAWAL: (id) => `/api/admin/withdrawals/${id}/reject`,
    REPORTS: '/api/admin/reports',
    RESOLVE_REPORT: (id) => `/api/admin/reports/${id}/resolve`,
    SUSPEND_REPORTED_CAMPAIGN: (id) => `/api/admin/reports/${id}/suspend`,
    DELETE_REPORTED_CAMPAIGN: (id) => `/api/admin/reports/${id}/campaign`,
  },
};

module.exports = API_ENDPOINTS;
