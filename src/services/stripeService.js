const stripe = require('../config/stripe');
const CREDIT_PACKAGES = require('../constants/creditPackages');
const Payment = require('../models/Payment');
const User = require('../models/User');
const NotificationService = require('./notificationService');
const AppError = require('../utils/AppError');

// Store mock sessions for local dev testing
const mockSessionsStore = new Map();

class StripeService {
  /**
   * Create a Stripe Checkout Session for a credit package.
   * Prices and credit amounts are strictly derived from server-side constants.
   * Creates a pending Payment record.
   */
  static async createCheckoutSession(packageId, user) {
    const selectedPackage = CREDIT_PACKAGES[packageId];
    if (!selectedPackage) {
      throw new AppError('Invalid credit package selected. Allowed packages: credits_100, credits_300, credits_800, credits_1500.', 400);
    }

    const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';

    // Development / Mock mode fallback when using mock Stripe key
    if (process.env.NODE_ENV === 'development' && process.env.STRIPE_SECRET_KEY === 'sk_test_mock') {
      const mockSessionId = `cs_test_mock_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      const mockSessionData = {
        id: mockSessionId,
        payment_status: 'paid',
        payment_intent: `pi_test_mock_${Date.now()}`,
        currency: 'usd',
        customer_email: user.email,
        metadata: {
          userId: (user._id || user.id).toString(),
          userEmail: user.email,
          packageId: selectedPackage.packageId,
          credits: selectedPackage.credits.toString(),
          amountUSD: selectedPackage.amountUSD.toString(),
        },
      };
      mockSessionsStore.set(mockSessionId, mockSessionData);

      // Create pending payment record
      await Payment.create({
        userId: user._id || user.id,
        userEmail: user.email,
        packageId: selectedPackage.packageId,
        credits: selectedPackage.credits,
        amount: selectedPackage.amountUSD,
        currency: 'usd',
        stripeSessionId: mockSessionId,
        status: 'pending',
      });

      return {
        sessionId: mockSessionId,
        url: `${clientUrl}/payment/success?session_id=${mockSessionId}`,
        package: selectedPackage,
      };
    }

    try {
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        customer_email: user.email,
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: {
                name: selectedPackage.name,
                description: `Purchase ${selectedPackage.credits} platform credits to support crowdfunding campaigns.`,
              },
              unit_amount: selectedPackage.amountCents,
            },
            quantity: 1,
          },
        ],
        mode: 'payment',
        success_url: `${clientUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${clientUrl}/payment/cancel`,
        metadata: {
          userId: (user._id || user.id).toString(),
          userEmail: user.email,
          packageId: selectedPackage.packageId,
          credits: selectedPackage.credits.toString(),
          amountUSD: selectedPackage.amountUSD.toString(),
        },
      });

      // Store pending payment record
      await Payment.create({
        userId: user._id || user.id,
        userEmail: user.email,
        packageId: selectedPackage.packageId,
        credits: selectedPackage.credits,
        amount: selectedPackage.amountUSD,
        currency: 'usd',
        stripeSessionId: session.id,
        status: 'pending',
      });

      return {
        sessionId: session.id,
        url: session.url,
        package: selectedPackage,
      };
    } catch (error) {
      throw new AppError(`Stripe Checkout Error: ${error.message}`, 400);
    }
  }

  /**
   * Idempotent fulfillment of completed payment orders.
   * Ensures credits are increased EXACTLY ONCE per transaction/session.
   */
  static async fulfillPaymentOrder(session) {
    const sessionId = session.id;

    // 1) Idempotency check: if already completed, return existing record without double-granting credits!
    const completedPayment = await Payment.findOne({
      stripeSessionId: sessionId,
      status: 'completed',
    });

    if (completedPayment) {
      console.log(`ℹ️ Payment session ${sessionId} has already been fulfilled and completed.`);
      return completedPayment;
    }

    const { userId, userEmail, packageId, credits, amountUSD } = session.metadata || {};

    if (!userId || !credits || !amountUSD) {
      throw new AppError('Invalid payment session metadata: Missing credit fulfillment claims.', 400);
    }

    const creditAmount = Number(credits);
    const amountInUSD = Number(amountUSD);
    const recipientEmail = userEmail || session.customer_email || session.customer_details?.email;
    const paymentIntentId = session.payment_intent ? (typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent.id) : null;

    // 2) Atomically increase Supporter's credit balance
    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { $inc: { credits: creditAmount } },
      { returnDocument: 'after' }
    );

    if (!updatedUser) {
      throw new AppError(`User associated with payment not found (ID: ${userId}).`, 404);
    }

    // 3) Update / Store Payment audit log document with completed status
    const payment = await Payment.findOneAndUpdate(
      { stripeSessionId: sessionId },
      {
        userId,
        userEmail: recipientEmail,
        packageId: packageId || 'credits_100',
        credits: creditAmount,
        amount: amountInUSD,
        currency: session.currency || 'usd',
        stripeSessionId: sessionId,
        stripePaymentIntentId: paymentIntentId,
        transactionId: paymentIntentId || sessionId,
        status: 'completed',
      },
      { upsert: true, returnDocument: 'after' }
    );

    // 4) Notify Supporter of successful credit purchase
    await NotificationService.createNotification({
      recipientId: userId,
      toEmail: recipientEmail,
      title: 'Credits Purchased! 🎉',
      message: `Your purchase of ${creditAmount} credits for $${amountInUSD} USD was processed successfully. New balance: ${updatedUser.credits} credits.`,
      type: 'CREDIT_PURCHASED',
      actionRoute: '/dashboard/supporter',
    });

    console.log(`✅ Fulfilling payment session ${sessionId}: Added ${creditAmount} credits to user ${userId}`);
    return payment;
  }

  /**
   * Verify session directly with Stripe API and fulfill order if paid.
   */
  static async verifyAndFulfillSession(sessionId, user) {
    if (process.env.NODE_ENV === 'development' && sessionId.startsWith('cs_test_mock_')) {
      const mockSession = mockSessionsStore.get(sessionId) || {
        id: sessionId,
        payment_status: 'paid',
        payment_intent: `pi_test_mock_${Date.now()}`,
        currency: 'usd',
        customer_email: user.email,
        metadata: {
          userId: (user._id || user.id).toString(),
          userEmail: user.email,
          packageId: 'credits_300',
          credits: '300',
          amountUSD: '25',
        },
      };
      return this.fulfillPaymentOrder(mockSession);
    }

    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId);

      if (session.payment_status !== 'paid') {
        throw new AppError('Payment has not been completed by Stripe.', 400);
      }

      return await this.fulfillPaymentOrder(session);
    } catch (error) {
      throw new AppError(`Payment verification failed: ${error.message}`, 400);
    }
  }

  /**
   * Verify Webhook raw body signature from Stripe.
   */
  static verifyWebhookSignature(rawBody, signature) {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) {
      throw new AppError('Stripe webhook secret is not configured in server environment', 500);
    }
    try {
      return stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } catch (error) {
      throw new AppError(`Stripe Webhook Signature Verification Failed: ${error.message}`, 400);
    }
  }
}

module.exports = StripeService;
