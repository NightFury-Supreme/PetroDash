const { buildEmailTemplate } = require('./layout');

module.exports = buildEmailTemplate({
  subject: 'Verify your {{siteName}} account',
  preheader: 'Your verification code is {{verificationCode}}.',
  eyebrow: 'Email Verification',
  title: 'Verify your email',
  accent: 'orange',
  paragraphs: [
    'Thanks for creating your {{siteName}} account. Enter the code below to confirm your email address and continue.',
  ],
  codeBox: {
    label: 'Verification Code',
    value: '{{verificationCode}}',
    caption: 'This code expires in 15 minutes.',
  },
  notice: {
    tone: 'orange',
    title: 'Security notice',
    body: 'Never share this code with anyone. {{siteName}} support will never ask for your verification code.',
  },
  secondaryNote: "If you didn't request this email, you can safely ignore it.",
  text: 'Welcome to {{siteName}}, {{username}}! Your verification code is: {{verificationCode}}. This code will expire in 15 minutes.',
});
