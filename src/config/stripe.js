const Stripe = require('stripe');

const stripeSecretKey = process.env.STRIPE_SECRET_KEY || 'sk_test_mock_secret_key';

const stripe = new Stripe(stripeSecretKey, {
  apiVersion: '2023-10-16',
});

module.exports = stripe;
