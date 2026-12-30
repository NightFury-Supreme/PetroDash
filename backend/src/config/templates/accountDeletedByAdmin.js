const { buildEmailTemplate } = require('./layout');

module.exports = buildEmailTemplate({
  subject: 'Your account has been deleted by an admin',
  preheader: 'Your {{siteName}} account was removed by an administrator.',
  eyebrow: 'Account Deleted',
  title: 'Account deleted by admin',
  statusLabel: 'Removed',
  accent: 'red',
  paragraphs: [
    'Your {{siteName}} account has been permanently deleted by an administrator.',
    'All data associated with your account, including active subscriptions and server instances, has been removed.',
  ],
  notice: {
    tone: 'red',
    title: 'Need assistance?',
    body: 'If you believe this action was taken in error, please reach out to our support team.',
  },
  text: 'Your {{siteName}} account has been permanently deleted by an admin.',
});
