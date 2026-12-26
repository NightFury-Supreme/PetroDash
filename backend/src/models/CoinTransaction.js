const mongoose = require('mongoose');
const { generatePublicId } = require('../utils/publicId');

const CoinTransactionSchema = new mongoose.Schema(
  {
    publicId: { type: String, unique: true, index: true, sparse: true, default: () => generatePublicId('coinTransaction') },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    serverId: { type: mongoose.Schema.Types.ObjectId, ref: 'Server', default: null, index: true },
    type: {
      type: String,
      enum: [
        'server_create_charge',
        'server_hourly_charge',
        'server_unsuspend_charge',
        'server_renewal_charge',
        'credit_topup',
        'plan_bonus',
        'earn',
        'gift',
        'gift_create',
        'shop_purchase',
        'referral',
        'admin_adjust',
        'refund',
      ],
      required: true,
    },
    amount: { type: Number, required: true },
    balanceAfter: { type: Number, required: true },
    description: { type: String, default: '', maxlength: 300 },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

CoinTransactionSchema.index({ userId: 1, createdAt: -1 });
CoinTransactionSchema.index({ serverId: 1, createdAt: -1 });
CoinTransactionSchema.index({ userId: 1, serverId: 1, type: 1, 'meta.hourBucket': 1 });

CoinTransactionSchema.pre('validate', function () {
  if (!this.publicId) {
    this.publicId = generatePublicId('coinTransaction');
  }
});

module.exports = mongoose.model('CoinTransaction', CoinTransactionSchema);
