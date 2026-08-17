const Payment = require('../models/Payment');
const StripeService = require('../services/stripeService');
const catchAsync = require('../utils/catchAsync');
const { sendSuccess } = require('../utils/responseHandler');

/**
 * POST /api/payments/create-checkout-session
 * Create Stripe Checkout session for server-side credit packages.
 */
const createCheckoutSession = catchAsync(async (req, res, next) => {
  const { packageId } = req.body;
  const result = await StripeService.createCheckoutSession(packageId, req.user);
  return sendSuccess(res, 200, 'Stripe checkout session created successfully', result);
});

/**
 * POST /api/payments/verify-session
 * Verify payment session and fulfill credit addition idempotently.
 */
const verifyPaymentSession = catchAsync(async (req, res, next) => {
  const { sessionId } = req.body;
  const payment = await StripeService.verifyAndFulfillSession(sessionId, req.user);
  return sendSuccess(res, 200, 'Payment verified and credits credited successfully', { payment });
});

/**
 * POST /api/payments/webhook
 * Public Stripe Webhook Endpoint (Raw JSON buffer).
 */
const handleWebhook = catchAsync(async (req, res, next) => {
  const signature = req.headers['stripe-signature'];

  let event;
  try {
    event = StripeService.verifyWebhookSignature(req.body, signature);
  } catch (err) {
    console.error(`⚠️ Webhook signature error: ${err.message}`);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Handle checkout.session.completed
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    await StripeService.fulfillPaymentOrder(session);
  }

  return res.status(200).json({ received: true });
});

/**
 * GET /api/payments/my
 * Get authenticated user's payment purchase history.
 */
const getMyPayments = catchAsync(async (req, res, next) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;

  const filter = { userId: req.user._id };

  const [payments, total] = await Promise.all([
    Payment.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Payment.countDocuments(filter),
  ]);

  return sendSuccess(res, 200, 'Payment history retrieved successfully', { payments }, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
});

module.exports = {
  createCheckoutSession,
  verifyPaymentSession,
  handleWebhook,
  getMyPayments,
};
