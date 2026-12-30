const { buildEmailTemplate } = require('./layout');

module.exports = buildEmailTemplate({
  subject: 'New login to your account',
  preheader: 'New sign-in from {{location}} ({{device}}).',
  eyebrow: 'Security Alert',
  title: 'New login detected',
  statusLabel: 'Alert',
  accent: 'amber',
  paragraphs: [
    'A new session just signed in to your {{siteName}} account. Review the details below to confirm it was you.',
  ],
  detailsTitle: 'Session Details',
  details: [
    { label: 'Device', value: '{{device}}' },
    { label: 'Browser', value: '{{browser}}' },
    { label: 'Location', value: '{{location}}' },
    { label: 'IP Address', value: '{{ip}}', mono: true },
    { label: 'Time', value: '{{time}}', mono: true },
  ],
  notice: {
    tone: 'amber',
    title: 'Unrecognized activity?',
    body: 'Change your password immediately and revoke active sessions from your profile security settings.',
  },
  text: 'New login detected from {{device}} using {{browser}} in {{location}} (IP: {{ip}}) at {{time}}.',
});
