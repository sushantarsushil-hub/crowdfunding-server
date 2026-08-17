const { body } = require('express-validator');

const createWithdrawalValidator = [
  body(['withdrawalCredits', 'withdrawal_credit'])
    .custom((_, { req }) => {
      const credits = req.body.withdrawalCredits || req.body.withdrawal_credit;
      if (credits === undefined || credits === null || credits === '') {
        throw new Error('Withdrawal credit quantity is required');
      }
      const num = Number(credits);
      if (!Number.isInteger(num) || num < 200) {
        throw new Error('Minimum withdrawal quantity is 200 credits');
      }
      return true;
    }),
  body(['paymentSystem', 'payment_system'])
    .optional()
    .custom((val) => {
      if (val) {
        const normalized = val.toString().trim().toLowerCase().replace(/\s+/g, '_');
        const allowed = ['bank_transfer', 'stripe', 'paypal', 'bkash', 'nagad', 'rocket', 'manual', 'direct_wire_bank_transfer', 'stripe_connect_payout', 'paypal_express'];
        if (!allowed.includes(normalized)) {
          throw new Error('Selected payment system is not supported');
        }
      }
      return true;
    }),
  body(['accountNumber', 'account_number'])
    .custom((_, { req }) => {
      const acc = req.body.accountNumber || req.body.account_number;
      if (!acc || !acc.toString().trim()) {
        throw new Error('Account number or payout handle is required');
      }
      return true;
    }),
];

const rejectWithdrawalValidator = [
  body('rejectionReason')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Rejection reason cannot exceed 500 characters'),
];

module.exports = {
  createWithdrawalValidator,
  rejectWithdrawalValidator,
};
