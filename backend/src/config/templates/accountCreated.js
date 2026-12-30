const { buildEmailTemplate } = require('./layout');

module.exports = buildEmailTemplate({
  subject: 'Welcome to {{siteName}}',
  preheader: 'Your {{siteName}} account is ready.',
  eyebrow: 'Account Created',
  title: 'Welcome to {{siteName}}',
  statusLabel: 'Active',
  accent: 'green',
  paragraphs: [
    'Your {{siteName}} account has been created and is ready to use. You can now deploy servers, manage resources, and access your dashboard.',
  ],
  notice: {
    tone: 'orange',
    title: 'Security recommendation',
    body: 'Enable Two-Factor Authentication (2FA) from your profile security settings to keep your account protected.',
  },
  cta: { label: 'Open Dashboard', href: '{{frontendUrl}}/dashboard' },
  text: 'Welcome to {{siteName}}, {{username}}! Your account has been created and is ready to use.',
});
