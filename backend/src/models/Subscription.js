const mongoose = require('mongoose');
const { generatePublicId } = require('../utils/publicId');

const subscriptionSchema = new mongoose.Schema(
  {
    publicId: { type: String, unique: true, index: true, sparse: true, default: () => generatePublicId('subscription') },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true, required: false, default: null },
    planId: { type: mongoose.Schema.Types.ObjectId, ref: 'Plan', required: true },
    userPlanId: { type: mongoose.Schema.Types.ObjectId, ref: 'UserPlan', default: null },
    provider: { type: String, enum: ['paypal', 'razorpay'], required: true, default: 'paypal' },
    providerSubscriptionId: { type: String, required: true },
    providerPlanId: { type: String, required: true, default: '' },
    paypalSubscriptionId: { type: String },
    billingCycle: { type: String, enum: ['monthly', 'quarterly', 'semi-annual', 'annual'], required: true, default: 'monthly' },
    status: {
      type: String,
      enum: ['incomplete', 'trialing', 'active', 'past_due', 'paused', 'canceled', 'expired'],
      default: 'incomplete',
    },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, default: 'USD' },
    firstCycleAmount: { type: Number, default: null },
    couponCode: { type: String, default: null },
    discountAmount: { type: Number, default: 0 },
    baseAmount: { type: Number, default: null },
    baseCurrency: { type: String, default: null },
    exchangeRate: { type: Number, default: null },
    rateTimestamp: { type: Date, default: null },
    markupPercent: { type: Number, default: 0 },
    roundingMode: { type: String, default: 'standard' },
    rateSource: { type: String, default: '' },
    currentPeriodStart: { type: Date, default: Date.now },
    currentPeriodEnd: { type: Date, default: null },
    cycleCount: { type: Number, default: 0, min: 0 },
    cancelAtPeriodEnd: { type: Boolean, default: false },
    canceledAt: { type: Date, default: null },
    pausedAt: { type: Date, default: null },
    lastPaymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },
    lastPaymentPublicId: { type: String, default: null },
    lastInvoiceNumber: { type: String },
    trialEnd: { type: Date },
    pendingChange: { type: Object },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

subscriptionSchema.index({ provider: 1, providerSubscriptionId: 1 }, { unique: true });
subscriptionSchema.index(
  { paypalSubscriptionId: 1 },
  {
    name: 'uniq_legacy_paypal_subscription',
    unique: true,
    partialFilterExpression: { paypalSubscriptionId: { $type: 'string' } },
  }
);
subscriptionSchema.index({ userId: 1, status: 1 });
subscriptionSchema.index({ status: 1, currentPeriodEnd: 1 });
subscriptionSchema.index({ createdAt: -1 });

subscriptionSchema.pre('validate', function () {
  if (!this.publicId) {
    this.publicId = generatePublicId('subscription');
  }
  if (!this.providerSubscriptionId && this.paypalSubscriptionId) {
    this.providerSubscriptionId = this.paypalSubscriptionId;
    this.provider = 'paypal';
  }
  if (this.provider === 'paypal' && this.providerSubscriptionId && !this.paypalSubscriptionId) {
    this.paypalSubscriptionId = this.providerSubscriptionId;
  }
});

module.exports = mongoose.model('Subscription', subscriptionSchema);
