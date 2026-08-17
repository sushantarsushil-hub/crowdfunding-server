const mongoose = require('mongoose');

const contributionSchema = new mongoose.Schema(
  {
    campaignId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Campaign',
      required: [true, 'Campaign ID reference is required'],
      index: true,
    },
    campaignTitle: {
      type: String,
      required: [true, 'Campaign title snapshot is required'],
      trim: true,
    },
    contributionAmount: {
      type: Number,
      required: [true, 'Contribution amount in credits is required'],
      min: [1, 'Contribution amount must be at least 1 credit'],
    },
    supporterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Supporter ID reference is required'],
      index: true,
    },
    supporterEmail: {
      type: String,
      required: [true, 'Supporter email is required'],
      lowercase: true,
      trim: true,
    },
    supporterName: {
      type: String,
      required: [true, 'Supporter name is required'],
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
    message: {
      type: String,
      default: '',
      trim: true,
    },
    status: {
      type: String,
      enum: {
        values: ['pending', 'approved', 'rejected'],
        message: '{VALUE} is not a valid contribution status',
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
contributionSchema.virtual('campaign_id').get(function () { return this.campaignId; }).set(function (v) { this.campaignId = v; });
contributionSchema.virtual('campaign_title').get(function () { return this.campaignTitle; }).set(function (v) { this.campaignTitle = v; });
contributionSchema.virtual('contribution_amount').get(function () { return this.contributionAmount; }).set(function (v) { this.contributionAmount = v; });
contributionSchema.virtual('supporter_id').get(function () { return this.supporterId; }).set(function (v) { this.supporterId = v; });
contributionSchema.virtual('supporter_email').get(function () { return this.supporterEmail; }).set(function (v) { this.supporterEmail = v; });
contributionSchema.virtual('supporter_name').get(function () { return this.supporterName; }).set(function (v) { this.supporterName = v; });
contributionSchema.virtual('creator_id').get(function () { return this.creatorId; }).set(function (v) { this.creatorId = v; });
contributionSchema.virtual('creator_name').get(function () { return this.creatorName; }).set(function (v) { this.creatorName = v; });
contributionSchema.virtual('creator_email').get(function () { return this.creatorEmail; }).set(function (v) { this.creatorEmail = v; });
contributionSchema.virtual('current_date').get(function () { return this.createdAt; });

// Indexes
contributionSchema.index({ campaignId: 1, createdAt: -1 });
contributionSchema.index({ supporterId: 1, createdAt: -1 });
contributionSchema.index({ creatorId: 1, status: 1, createdAt: -1 });

const Contribution = mongoose.model('Contribution', contributionSchema);

module.exports = Contribution;
