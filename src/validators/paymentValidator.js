const { body } = require('express-validator');

const createCheckoutSessionValidator = [
  body('packageId')
    .trim()
    .notEmpty()
    .withMessage('Credit packageId is required')
    .isIn([
      'credits_100', 'credits_300', 'credits_800', 'credits_1500',
      'pkg_100', 'pkg_300', 'pkg_800', 'pkg_1500'
    ])
    .withMessage('Selected packageId is invalid. Allowed packages: credits_100, credits_300, credits_800, credits_1500.'),
];

const verifySessionValidator = [
  body('sessionId')
    .trim()
    .notEmpty()
    .withMessage('Stripe Checkout sessionId is required'),
];

module.exports = {
  createCheckoutSessionValidator,
  verifySessionValidator,
};
