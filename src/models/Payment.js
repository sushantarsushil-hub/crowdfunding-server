const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID reference is required'],
      index: true,
    },
    userEmail: {
      type: String,
      required: [true, 'User email is required'],
      lowercase: true,
      trim: true,
    },
    packageId: {
      type: String,
      required: [true, 'Credit package identifier is required'],
      trim: true,
    },
    credits: {
      type: Number,
      required: [true, 'Purchased credits quantity is required'],
      min: [1, 'Purchased credits must be at least 1 credit'],
    },
    amount: {
      type: Number,
      required: [true, 'Payment amount is required'],
      min: [0.01, 'Payment amount must be greater than 0'],
    },
    currency: {
      type: String,
      default: 'usd',
      lowercase: true,
      trim: true,
    },
    paymentProvider: {
      type: String,
      default: 'stripe',
      trim: true,
    },
    stripeSessionId: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },
    stripePaymentIntentId: {
      type: String,
      sparse: true,
    },
    transactionId: {
      type: String,
      sparse: true,
    },
    status: {
      type: String,
      enum: {
        values: ['pending', 'completed', 'failed'],
        message: '{VALUE} is not a valid payment status',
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

// Virtual aliases for snake_case field compatibility
paymentSchema.virtual('user_id').get(function () { return this.userId; }).set(function (v) { this.userId = v; });
paymentSchema.virtual('user_email').get(function () { return this.userEmail; }).set(function (v) { this.userEmail = v; });
paymentSchema.virtual('package_id').get(function () { return this.packageId; }).set(function (v) { this.packageId = v; });
paymentSchema.virtual('package').get(function () { return this.packageId; }).set(function (v) { this.packageId = v; });
paymentSchema.virtual('payment_provider').get(function () { return this.paymentProvider; }).set(function (v) { this.paymentProvider = v; });
paymentSchema.virtual('stripe_session_id').get(function () { return this.stripeSessionId; }).set(function (v) { this.stripeSessionId = v; });
paymentSchema.virtual('stripe_payment_intent_id').get(function () { return this.stripePaymentIntentId; }).set(function (v) { this.stripePaymentIntentId = v; });

// Indexes
paymentSchema.index({ userId: 1, createdAt: -1 });
paymentSchema.index({ status: 1, createdAt: -1 });

const Payment = mongoose.model('Payment', paymentSchema);

module.exports = Payment;
