const { buildEmailTemplate } = require('./layout');

module.exports = buildEmailTemplate({
  subject: 'Reset your {{siteName}} password',
  preheader: 'Your password reset code is {{resetCode}}.',
  eyebrow: 'Account Security',
  title: 'Reset your password',
  accent: 'orange',
  paragraphs: [
    'We received a request to reset the password for your {{siteName}} account. Enter the code below to continue.',
  ],
  codeBox: {
    label: 'Reset Code',
    value: '{{resetCode}}',
    caption: 'This code expires in 15 minutes.',
  },
  notice: {
    tone: 'orange',
    title: 'Security notice',
    body: 'Never share this code with anyone. If you did not request a reset, your password has not been changed.',
  },
  secondaryNote: "If you didn't request a password reset, you can safely ignore this email.",
  text: 'Your password reset code is: {{resetCode}}. It expires in 15 minutes.',
});
