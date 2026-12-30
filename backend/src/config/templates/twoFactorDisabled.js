const { buildEmailTemplate } = require('./layout');

module.exports = buildEmailTemplate({
  subject: 'Warning: Two-Factor Authentication Disabled',
  preheader: '2FA was disabled on your {{siteName}} account.',
  eyebrow: 'Security Alert',
  title: '2FA disabled',
  statusLabel: 'Disabled',
  accent: 'red',
  paragraphs: [
    'Two-factor authentication (2FA) has been disabled on your {{siteName}} account. Your account now relies on password sign-in only.',
  ],
  notice: {
    tone: 'red',
    title: 'Did you make this change?',
    body: 'If you did not disable 2FA, contact support and re-enable two-factor authentication immediately.',
  },
  text: 'Two-factor authentication has been disabled for your {{siteName}} account. If you did not do this, please contact support immediately.',
});
