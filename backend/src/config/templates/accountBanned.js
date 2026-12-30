const { buildEmailTemplate } = require('./layout');

module.exports = buildEmailTemplate({
  subject: 'Your account has been banned',
  preheader: 'Your {{siteName}} account has been suspended.',
  eyebrow: 'Account Status',
  title: 'Account suspended',
  statusLabel: 'Banned',
  accent: 'red',
  paragraphs: [
    'Your {{siteName}} account has been suspended. While suspended, you cannot sign in, create servers, or access existing instances.',
  ],
  heroStat: {
    label: 'Reason for ban',
    value: '{{reason}}',
    meta: 'Suspended until: {{until}}',
    metaTone: 'red',
  },
  notice: {
    tone: 'red',
    title: 'Account restrictions',
    body: 'Running services and recurring billing may be paused or removed depending on the violation.',
  },
  text: 'Your account has been banned. Reason: {{reason}}. Until: {{until}}',
});
