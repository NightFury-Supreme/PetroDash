const { buildEmailTemplate } = require('./layout');

module.exports = buildEmailTemplate({
  subject: 'Server created: {{serverName}}',
  preheader: 'Your server {{serverName}} is deployed and ready.',
  eyebrow: 'Server Provisioned',
  title: 'Server ready',
  statusLabel: 'Active',
  accent: 'green',
  paragraphs: [
    'Your new server <strong>{{serverName}}</strong> has been deployed and is ready to manage from your dashboard.',
  ],
  sections: [
    {
      title: 'Server Info',
      layout: 'rows',
      items: [
        { label: 'Server ID', value: '{{serverId}}', mono: true },
        { label: 'Location', value: '{{locationHtml}}' },
        { label: 'Egg', value: '{{eggHtml}}' },
      ],
    },
    {
      title: 'Allocated Resources',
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
  text: 'Your server {{serverName}} has been created. Server ID: {{serverId}}',
});
