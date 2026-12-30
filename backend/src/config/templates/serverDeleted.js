const { buildEmailTemplate } = require('./layout');

module.exports = buildEmailTemplate({
  subject: 'Server deleted: {{serverName}}',
  preheader: 'Your server {{serverName}} has been permanently deleted.',
  eyebrow: 'Server Status',
  title: 'Server deleted',
  statusLabel: 'Deleted',
  accent: 'neutral',
  paragraphs: [
    'Your server <strong>{{serverName}}</strong> has been deleted from your account and all associated data has been removed.',
  ],
  sections: [
    {
      title: 'Removed Server',
      layout: 'rows',
      items: [
        { label: 'Server ID', value: '{{serverId}}', mono: true },
        { label: 'Location', value: '{{locationHtml}}' },
        { label: 'Egg', value: '{{eggHtml}}' },
      ],
    },
    {
      title: 'Released Resources',
      layout: 'grid',
      items: [
        { label: 'CPU', value: '{{cpu}}%' },
        { label: 'Memory', value: '{{ram}} MB' },
        { label: 'Disk', value: '{{disk}} MB' },
        { label: 'Databases', value: '{{databases}}' },
        { label: 'Ports', value: '{{ports}}' },
      ],
    },
  ],
  cta: { label: 'Open Dashboard', href: '{{frontendUrl}}/dashboard' },
  text: 'Your server {{serverName}} has been deleted.',
});
