const { buildEmailTemplate } = require('./layout');

module.exports = buildEmailTemplate({
  subject: 'Notice: Your {{siteName}} password has been changed',
  preheader: 'Your {{siteName}} password was updated.',
  eyebrow: 'Account Security',
  title: 'Password updated',
  statusLabel: 'Updated',
  accent: 'blue',
  paragraphs: [
    'The password for your {{siteName}} account has been changed successfully.',
  ],
  notice: {
    tone: 'amber',
    title: 'Did you make this change?',
    body: 'If this was you, no action is needed. Otherwise, contact support immediately to secure your account.',
  },
  text: 'Your {{siteName}} password has been successfully changed. If you did not make this change, please contact support immediately to secure your account.',
});
