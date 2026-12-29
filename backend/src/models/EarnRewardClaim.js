const mongoose = require('mongoose');
const { generatePublicId } = require('../utils/publicId');

const EarnRewardClaimSchema = new mongoose.Schema(
  {
    publicId: {
      type: String,
      unique: true,
      index: true,
      sparse: true,
      default: () => generatePublicId('earnRewardClaim'),
    },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    rewardType: { type: String, enum: ['discord_join'], required: true, index: true },
    scopeKey: { type: String, required: true },
    externalAccountId: { type: String, required: true },
    rewardCoins: { type: Number, required: true, min: 0 },
    claimedAt: { type: Date, default: () => new Date(), index: true },
    meta: { type: Object, default: {} },
  },
  { timestamps: true }
);

EarnRewardClaimSchema.index(
  { rewardType: 1, scopeKey: 1, userId: 1 },
  { unique: true, name: 'uniq_reward_claim_user' }
);
EarnRewardClaimSchema.index(
  { rewardType: 1, scopeKey: 1, externalAccountId: 1 },
  { unique: true, name: 'uniq_reward_claim_external' }
);

EarnRewardClaimSchema.pre('validate', function () {
  if (!this.publicId) {
    this.publicId = generatePublicId('earnRewardClaim');
  }
});

module.exports = mongoose.model('EarnRewardClaim', EarnRewardClaimSchema);
