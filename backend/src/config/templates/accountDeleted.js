const { buildEmailTemplate } = require('./layout');

module.exports = buildEmailTemplate({
  subject: 'Your account has been deleted',
  preheader: 'Your {{siteName}} account was permanently deleted.',
  eyebrow: 'Account Deleted',
  title: 'Account deleted',
  statusLabel: 'Deleted',
  accent: 'neutral',
  paragraphs: [
    'Your {{siteName}} account has been permanently deleted as requested.',
    'All associated data, servers, and active subscriptions have been erased from our systems. You are always welcome back anytime.',
  ],
  notice: {
    tone: 'neutral',
    title: 'Action complete',
    body: 'This action cannot be undone. No further charges will occur.',
  },
  text: 'Your account was deleted as requested.',
});
