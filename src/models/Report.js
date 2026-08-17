const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema(
  {
    campaignId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Campaign',
      required: [true, 'Reported Campaign ID reference is required'],
      index: true,
    },
    campaignTitle: {
      type: String,
      required: [true, 'Campaign title snapshot is required'],
      trim: true,
    },
    reporterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reporter User ID reference is required'],
      index: true,
    },
    reporterName: {
      type: String,
      required: [true, 'Reporter name is required'],
      trim: true,
    },
    reporterEmail: {
      type: String,
      required: [true, 'Reporter email is required'],
      lowercase: true,
      trim: true,
    },
    reason: {
      type: String,
      required: [true, 'Report reason is required'],
      trim: true,
      minlength: [10, 'Reason must be at least 10 characters long'],
    },
    status: {
      type: String,
      enum: {
        values: ['pending', 'reviewed', 'dismissed', 'resolved'],
        message: '{VALUE} is not a valid report status',
      },
      default: 'pending',
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual aliases for compatibility
reportSchema.virtual('reporter_id').get(function () { return this.reporterId; }).set(function (v) { this.reporterId = v; });
reportSchema.virtual('reporter_name').get(function () { return this.reporterName; }).set(function (v) { this.reporterName = v; });
reportSchema.virtual('reporter_email').get(function () { return this.reporterEmail; }).set(function (v) { this.reporterEmail = v; });
reportSchema.virtual('campaign_id').get(function () { return this.campaignId; }).set(function (v) { this.campaignId = v; });
reportSchema.virtual('campaign_title').get(function () { return this.campaignTitle; }).set(function (v) { this.campaignTitle = v; });
reportSchema.virtual('date').get(function () { return this.createdAt; });

// Indexes
reportSchema.index({ campaignId: 1, status: 1 });
reportSchema.index({ reporterId: 1, createdAt: -1 });

const Report = mongoose.model('Report', reportSchema);

module.exports = Report;
