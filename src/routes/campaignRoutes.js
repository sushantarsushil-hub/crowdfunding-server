const express = require('express');
const {
  getPublicCampaigns,
  getCampaignById,
  createCampaign,
  updateCampaign,
  deleteCampaign,
  getMyCampaigns,
} = require('../controllers/campaignController');
const {
  createCampaignValidator,
  updateCampaignValidator,
} = require('../validators/campaignValidator');
const validate = require('../middlewares/validationMiddleware');
const { protect, requireRole } = require('../middlewares/authMiddleware');

const router = express.Router();

/**
 * @route   GET /api/v1/campaigns
 * @desc    Public discovery feed (Only status: "approved" & deadline > Date.now())
 * @access  Public
 */
router.get('/', getPublicCampaigns);

/**
 * @route   GET /api/v1/campaigns/my-campaigns
 * @desc    Get campaigns created by logged-in Creator
 * @access  Private (Creator)
 */
router.get('/my-campaigns', protect, requireRole('creator'), getMyCampaigns);
router.get('/my', protect, requireRole('creator'), getMyCampaigns);

/**
 * @route   POST /api/v1/campaigns
 * @desc    Create a new campaign (status: "pending", amountRaised: 0, creator derived from req.user)
 * @access  Private (Creator)
 */
router.post('/', protect, requireRole('creator'), createCampaignValidator, validate, createCampaign);

/**
 * @route   GET /api/v1/campaigns/:id
 * @desc    Get single campaign details by ID
 * @access  Public
 */
router.get('/:id', getCampaignById);

/**
 * @route   PATCH /api/v1/campaigns/:id
 * @desc    Update campaign details (Creator owner can update title, story, rewardInfo)
 * @access  Private (Creator Owner)
 */
router.patch('/:id', protect, requireRole('creator'), updateCampaignValidator, validate, updateCampaign);

/**
 * @route   DELETE /api/v1/campaigns/:id
 * @desc    Delete campaign and trigger cascade refunds to supporters
 * @access  Private (Creator Owner / Admin)
 */
router.delete('/:id', protect, deleteCampaign);

module.exports = router;
