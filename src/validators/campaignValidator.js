const { body } = require('express-validator');

const createCampaignValidator = [
  body(['title', 'campaign_title'])
    .custom((_, { req }) => {
      const val = (req.body.title || req.body.campaign_title || '').toString().trim();
      if (!val) throw new Error('Campaign title is required');
      if (val.length < 5 || val.length > 120) throw new Error('Title must be between 5 and 120 characters long');
      return true;
    }),
  body(['story', 'campaign_story'])
    .custom((_, { req }) => {
      const val = (req.body.story || req.body.campaign_story || '').toString().trim();
      if (!val) throw new Error('Campaign story is required');
      if (val.length < 20) throw new Error('Story must be at least 20 characters long');
      return true;
    }),
  body('category')
    .trim()
    .notEmpty()
    .withMessage('Category is required'),
  body(['fundingGoal', 'funding_goal'])
    .custom((_, { req }) => {
      const val = req.body.fundingGoal !== undefined ? req.body.fundingGoal : req.body.funding_goal;
      if (val === undefined || val === null || val === '') throw new Error('Funding goal in credits is required');
      const num = Number(val);
      if (!Number.isInteger(num) || num < 1) throw new Error('Funding goal must be a positive integer greater than 0');
      return true;
    }),
  body(['minimumContribution', 'minimum_contribution'])
    .optional()
    .custom((val) => {
      if (val !== undefined && val !== null && val !== '') {
        const num = Number(val);
        if (!Number.isInteger(num) || num < 1) throw new Error('Minimum contribution must be a positive integer');
      }
      return true;
    }),
  body('deadline')
    .notEmpty()
    .withMessage('Deadline date is required')
    .isISO8601()
    .withMessage('Deadline must be a valid ISO8601 date')
    .custom((value) => {
      const deadlineDate = new Date(value);
      if (deadlineDate <= new Date()) {
        throw new Error('Deadline date must be in the future');
      }
      return true;
    }),
  body(['imageUrl', 'image_url', 'campaign_image_url'])
    .custom((_, { req }) => {
      const url = (req.body.imageUrl || req.body.image_url || req.body.campaign_image_url || '').toString().trim();
      if (!url) throw new Error('Campaign image URL is required');
      if (!/^https?:\/\/.+/i.test(url)) throw new Error('Image URL must be a valid URL string');
      return true;
    }),
  body(['rewardInfo', 'reward_info'])
    .optional()
    .trim(),
];

const updateCampaignValidator = [
  body('title')
    .optional()
    .trim()
    .isLength({ min: 5, max: 120 })
    .withMessage('Title must be between 5 and 120 characters long'),
  body('story')
    .optional()
    .trim()
    .isLength({ min: 20 })
    .withMessage('Story must be at least 20 characters long'),
  body('rewardInfo')
    .optional()
    .trim(),
  // Reject forbidden field modifications
  body(['amountRaised', 'creatorId', 'status', 'rejectionReason', 'fundingGoal', 'deadline', 'imageUrl', 'category'])
    .custom((value, { req, path }) => {
      if (value !== undefined) {
        throw new Error(`Field '${path}' cannot be modified by the campaign creator.`);
      }
      return true;
    }),
];

const rejectCampaignValidator = [
  body('rejectionReason')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Rejection reason cannot exceed 500 characters'),
];

module.exports = {
  createCampaignValidator,
  updateCampaignValidator,
  rejectCampaignValidator,
};
