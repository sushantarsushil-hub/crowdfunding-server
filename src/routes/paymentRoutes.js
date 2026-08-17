const express = require('express');
const {
  createCheckoutSession,
  verifyPaymentSession,
  handleWebhook,
  getMyPayments,
} = require('../controllers/paymentController');
const {
  createCheckoutSessionValidator,
  verifySessionValidator,
} = require('../validators/paymentValidator');
const validate = require('../middlewares/validationMiddleware');
const { protect } = require('../middlewares/authMiddleware');

const router = express.Router();

/**
 * @route   POST /api/v1/payments/webhook
 * @desc    Public Stripe Webhook Handler (Raw Buffer)
 * @access  Public (Stripe Signature Verified)
 */
router.post('/webhook', express.raw({ type: 'application/json' }), handleWebhook);

/**
 * @route   POST /api/v1/payments/create-checkout-session
 * @desc    Create Stripe Checkout Session for credit purchase
 * @access  Private (Authenticated User)
 */
router.post('/create-checkout-session', protect, createCheckoutSessionValidator, validate, createCheckoutSession);

/**
 * @route   POST /api/v1/payments/verify-session
 * @desc    Verify Stripe Session & fulfill credits idempotently
 * @access  Private (Authenticated User)
 */
router.post('/verify-session', protect, verifySessionValidator, validate, verifyPaymentSession);

/**
 * @route   GET /api/v1/payments/my-payments
 * @desc    Get user's credit purchase payment history
 * @access  Private (Authenticated User)
 */
router.get('/my-payments', protect, getMyPayments);
router.get('/my', protect, getMyPayments);

module.exports = router;
