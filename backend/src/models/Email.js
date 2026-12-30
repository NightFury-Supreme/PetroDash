const mongoose = require('mongoose');
const { encryptSecret, decryptSecret, encryptUpdatePayload, isEncryptedSecret } = require('../lib/crypto');

const SMTP_SECRET_PATHS = ['smtp.pass'];

const emailSchema = new mongoose.Schema(
  {
    smtp: {
      enabled: { type: Boolean, default: false },
      host: { type: String, default: '' },
      port: { type: Number, default: 587 },
      secure: { type: Boolean, default: false },
      user: { type: String, default: '' },
      pass: { type: String, default: '' },
      fromEmail: { type: String, default: '' },
    },
    notifications: {
      billing: { type: Boolean, default: true },
      subscriptions: { type: Boolean, default: true },
      servers: { type: Boolean, default: true },
      reminders: { type: Boolean, default: true },
      adminActions: { type: Boolean, default: true },
      security: { type: Boolean, default: true },
      tickets: { type: Boolean, default: true },
      rewards: { type: Boolean, default: true },
    },
  },
  {
    timestamps: true,
  }
);

emailSchema.pre('save', function encryptSmtpPass() {
  if (this.smtp && typeof this.smtp.pass === 'string' && this.smtp.pass !== '' && !isEncryptedSecret(this.smtp.pass)) {
    this.smtp.pass = encryptSecret(this.smtp.pass);
  }
});

emailSchema.pre('findOneAndUpdate', function encryptSmtpUpdate() {
  const update = this.getUpdate();
  if (update) {
    this.setUpdate(encryptUpdatePayload(update, SMTP_SECRET_PATHS));
  }
});

emailSchema.pre('updateOne', function encryptSmtpUpdateOne() {
  const update = this.getUpdate();
  if (update) {
    this.setUpdate(encryptUpdatePayload(update, SMTP_SECRET_PATHS));
  }
});

function decryptEmailObject(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const copy = structuredClone(obj);
  if (copy.smtp && typeof copy.smtp.pass === 'string' && isEncryptedSecret(copy.smtp.pass)) {
    copy.smtp.pass = decryptSecret(copy.smtp.pass);
  }
  return copy;
}

emailSchema.statics.getOrCreate = async function () {
  const { getCache, setCache } = require('../lib/redis');
  const cacheKey = 'email:settings';

  const cached = await getCache(cacheKey);
  if (cached) return decryptEmailObject(cached);

  let doc = await this.findOne({}).lean();
  if (!doc) {
    const created = await this.create({});
    doc = created.toObject();
  }

  await setCache(cacheKey, doc, 300);
  return decryptEmailObject(doc);
};

module.exports = mongoose.model('Email', emailSchema);
