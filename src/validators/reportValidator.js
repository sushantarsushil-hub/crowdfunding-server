const { body } = require('express-validator');

const createReportValidator = [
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
  body('reason')
    .trim()
    .notEmpty()
    .withMessage('Report reason is required')
    .isLength({ min: 10, max: 500 })
    .withMessage('Report reason must be between 10 and 500 characters long'),
];

module.exports = {
  createReportValidator,
};
