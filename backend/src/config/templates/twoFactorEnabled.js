const { buildEmailTemplate } = require('./layout');

module.exports = buildEmailTemplate({
  subject: 'Two-Factor Authentication Enabled',
  preheader: '2FA protection is now active on your account.',
  eyebrow: 'Account Security',
  title: '2FA enabled',
  statusLabel: 'Protected',
  accent: 'green',
  paragraphs: [
    'Two-factor authentication (2FA) has been enabled on your {{siteName}} account. Your account now requires a verification code at sign-in.',
  ],
  notice: {
    tone: 'green',
    title: 'Did you make this change?',
    body: 'If this was you, keep your backup codes stored safely. Otherwise, contact support immediately.',
  },
  text: 'Two-factor authentication has been enabled for your {{siteName}} account.',
});
