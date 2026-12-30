const { buildEmailTemplate } = require('./layout');

module.exports = buildEmailTemplate({
  subject: 'Notice: Your {{siteName}} email has been changed',
  preheader: 'Your email address was updated to {{newEmail}}.',
  eyebrow: 'Account Security',
  title: 'Email address updated',
  statusLabel: 'Updated',
  accent: 'blue',
  paragraphs: [
    'The email address associated with your {{siteName}} account was recently changed to <strong>{{newEmail}}</strong>.',
  ],
  notice: {
    tone: 'amber',
    title: 'Did you make this change?',
    body: 'If this was you, no action is needed. Otherwise, contact support immediately to secure your account.',
  },
  text: 'The email address associated with your {{siteName}} account was recently changed to {{newEmail}}. If you did not make this change, please contact support immediately.',
});
