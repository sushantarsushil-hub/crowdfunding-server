const { body } = require('express-validator');

const createContributionValidator = [
  body(['campaignId', 'campaign_id'])
    .custom((_, { req }) => {
      const id = req.body.campaignId || req.body.campaign_id;
      if (!id || !id.toString().trim()) {
        throw new Error('Campaign ID is required');
      }
      const mongoose = require('mongoose');
      if (!mongoose.Types.ObjectId.isValid(id.toString().trim())) {
        throw new Error('Campaign ID must be a valid MongoDB ObjectId');
      }
      return true;
    }),
  body(['contributionAmount', 'contribution_amount', 'credits'])
    .custom((_, { req }) => {
      const amount = req.body.contributionAmount || req.body.contribution_amount || req.body.credits;
      if (amount === undefined || amount === null || amount === '') {
        throw new Error('Contribution amount in credits is required');
      }
      const num = Number(amount);
      if (!Number.isInteger(num) || num < 1) {
        throw new Error('Contribution amount must be a positive integer greater than 0');
      }
      return true;
    }),
  body('message')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Message cannot exceed 500 characters'),
];

const rejectContributionValidator = [
  body('rejectionReason')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Rejection reason cannot exceed 500 characters'),
];

module.exports = {
  createContributionValidator,
  rejectContributionValidator,
};
