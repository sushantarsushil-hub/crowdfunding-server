const mongoose = require('mongoose');

const withdrawalSchema = new mongoose.Schema(
  {
    creatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Creator ID reference is required'],
      index: true,
    },
    creatorEmail: {
      type: String,
      required: [true, 'Creator email is required'],
      lowercase: true,
      trim: true,
    },
    creatorName: {
      type: String,
      required: [true, 'Creator name is required'],
      trim: true,
    },
    withdrawalCredits: {
      type: Number,
      required: [true, 'Withdrawal credit quantity is required'],
      min: [200, 'Minimum withdrawal quantity is 200 credits'],
    },
    withdrawalAmount: {
      type: Number,
      required: [true, 'Withdrawal amount in USD is required'],
      min: [10, 'Minimum withdrawal value is $10 USD (200 credits)'],
    },
    paymentSystem: {
      type: String,
      default: 'bank_transfer',
      required: true,
      trim: true,
    },
    accountNumber: {
      type: String,
      required: [true, 'Payout account number or handle is required'],
      trim: true,
    },
    status: {
      type: String,
      enum: {
        values: ['pending', 'approved', 'rejected'],
        message: '{VALUE} is not a valid withdrawal status',
      },
      default: 'pending',
      index: true,
    },
    rejectionReason: {
      type: String,
      default: '',
      trim: true,
    },
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    processedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual aliases for snake_case field compatibility
withdrawalSchema.virtual('creator_id').get(function () { return this.creatorId; }).set(function (v) { this.creatorId = v; });
withdrawalSchema.virtual('creator_email').get(function () { return this.creatorEmail; }).set(function (v) { this.creatorEmail = v; });
withdrawalSchema.virtual('creator_name').get(function () { return this.creatorName; }).set(function (v) { this.creatorName = v; });
withdrawalSchema.virtual('withdrawal_credit').get(function () { return this.withdrawalCredits; }).set(function (v) { this.withdrawalCredits = v; });
withdrawalSchema.virtual('withdrawal_amount').get(function () { return this.withdrawalAmount; }).set(function (v) { this.withdrawalAmount = v; });
withdrawalSchema.virtual('payment_system').get(function () { return this.paymentSystem; }).set(function (v) { this.paymentSystem = v; });
withdrawalSchema.virtual('account_number').get(function () { return this.accountNumber; }).set(function (v) { this.accountNumber = v; });
withdrawalSchema.virtual('withdraw_date').get(function () { return this.createdAt; });

// Indexes
withdrawalSchema.index({ creatorId: 1, createdAt: -1 });
withdrawalSchema.index({ status: 1, createdAt: -1 });

const Withdrawal = mongoose.model('Withdrawal', withdrawalSchema);

module.exports = Withdrawal;
