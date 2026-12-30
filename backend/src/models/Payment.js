const mongoose = require('mongoose');
const { generatePublicId } = require('../utils/publicId');

const paymentSchema = new mongoose.Schema({
  publicId: { type: String, unique: true, index: true, sparse: true, default: () => generatePublicId('payment') },
  provider: { type: String, enum: ['paypal', 'razorpay', 'system'], default: 'paypal', required: true },
  providerOrderId: { type: String, required: true, unique: true },
  providerCaptureId: { type: String },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: false, default: null },
  itemType: { type: String, enum: ['plan', 'credit_topup'], default: 'plan' },
  planId: { type: mongoose.Schema.Types.ObjectId, ref: 'Plan', default: null },
  amount: { type: Number, required: true },
  currency: { type: String, default: 'USD' },
  baseAmount: { type: Number, default: null },
  baseCurrency: { type: String, default: null },
  exchangeRate: { type: Number, default: null },
  rateTimestamp: { type: Date, default: null },
  settlementAmount: { type: Number, default: null },
  settlementCurrency: { type: String, default: null },
  status: { type: String, enum: ['CREATED', 'PENDING', 'COMPLETED', 'FAILED', 'REFUNDED', 'VOIDED', 'REFUND_REQUIRED'], default: 'CREATED' },
  meta: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true });

paymentSchema.index({ userId: 1, status: 1 });
paymentSchema.index({ userId: 1, createdAt: -1 });
paymentSchema.index({ status: 1, createdAt: -1 });
paymentSchema.index({ createdAt: -1 });

paymentSchema.pre('validate', function () {
  if (!this.publicId) {
    this.publicId = generatePublicId('payment');
  }
});

module.exports = mongoose.model('Payment', paymentSchema);
