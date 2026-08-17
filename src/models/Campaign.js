const mongoose = require('mongoose');

const campaignSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Campaign title is required'],
      trim: true,
      minlength: [5, 'Title must be at least 5 characters'],
      maxlength: [120, 'Title cannot exceed 120 characters'],
    },
    story: {
      type: String,
      required: [true, 'Campaign story is required'],
      trim: true,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true,
      index: true,
    },
    fundingGoal: {
      type: Number,
      required: [true, 'Funding goal in credits is required'],
      min: [1, 'Funding goal must be at least 1 credit'],
      index: true,
    },
    minimumContribution: {
      type: Number,
      default: 1,
      min: [1, 'Minimum contribution must be at least 1 credit'],
    },
    deadline: {
      type: Date,
      required: [true, 'Campaign deadline is required'],
      index: true,
    },
    rewardInfo: {
      type: String,
      default: '',
      trim: true,
    },
    imageUrl: {
      type: String,
      required: [true, 'Campaign image URL is required'],
      trim: true,
    },
    creatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Creator ID reference is required'],
      index: true,
    },
    creatorName: {
      type: String,
      required: [true, 'Creator name is required'],
      trim: true,
    },
    creatorEmail: {
      type: String,
      required: [true, 'Creator email is required'],
      lowercase: true,
      trim: true,
    },
    amountRaised: {
      type: Number,
      default: 0,
      min: [0, 'Amount raised cannot be negative'],
      index: true,
    },
    status: {
      type: String,
      enum: {
        values: ['pending', 'approved', 'rejected', 'suspended'],
        message: '{VALUE} is not a valid campaign status',
      },
      default: 'pending',
      index: true,
    },
    rejectionReason: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual aliases for snake_case field compatibility
campaignSchema.virtual('campaign_title').get(function () { return this.title; }).set(function (v) { this.title = v; });
campaignSchema.virtual('campaign_story').get(function () { return this.story; }).set(function (v) { this.story = v; });
campaignSchema.virtual('funding_goal').get(function () { return this.fundingGoal; }).set(function (v) { this.fundingGoal = v; });
campaignSchema.virtual('minimum_contribution').get(function () { return this.minimumContribution; }).set(function (v) { this.minimumContribution = v; });
campaignSchema.virtual('reward_info').get(function () { return this.rewardInfo; }).set(function (v) { this.rewardInfo = v; });
campaignSchema.virtual('image_url').get(function () { return this.imageUrl; }).set(function (v) { this.imageUrl = v; });
campaignSchema.virtual('campaign_image_url').get(function () { return this.imageUrl; }).set(function (v) { this.imageUrl = v; });
campaignSchema.virtual('creator_id').get(function () { return this.creatorId; }).set(function (v) { this.creatorId = v; });
campaignSchema.virtual('creator_email').get(function () { return this.creatorEmail; }).set(function (v) { this.creatorEmail = v; });
campaignSchema.virtual('creator_name').get(function () { return this.creatorName; }).set(function (v) { this.creatorName = v; });
campaignSchema.virtual('amount_raised').get(function () { return this.amountRaised; }).set(function (v) { this.amountRaised = v; });

// Indexes specified in prompt: status, deadline, category, creator_id, amount_raised, fundingGoal
campaignSchema.index({ status: 1, deadline: 1 });
campaignSchema.index({ status: 1, createdAt: -1 });
campaignSchema.index({ creatorId: 1, status: 1 });
campaignSchema.index({ category: 1, status: 1 });
campaignSchema.index({ amountRaised: -1 });
campaignSchema.index({ status: 1, category: 1, deadline: 1 });
campaignSchema.index({ status: 1, fundingGoal: 1 });

const Campaign = mongoose.model('Campaign', campaignSchema);

module.exports = Campaign;
