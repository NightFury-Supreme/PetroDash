const { buildEmailTemplate } = require('./layout');

module.exports = buildEmailTemplate({
  subject: 'Support Ticket Received: {{title}}',
  preheader: 'Ticket #{{ticketId}} has been created.',
  eyebrow: 'Support Request',
  title: 'Ticket created',
  statusLabel: 'Open',
  accent: 'green',
  paragraphs: [
    'We received your support ticket <strong>{{title}}</strong>. Our team has been notified and will respond shortly.',
  ],
  detailsTitle: 'Ticket Details',
  details: [
    { label: 'Ticket ID', value: '#{{ticketId}}', mono: true },
    { label: 'Category', value: '{{category}}' },
    { label: 'Priority', value: '{{priority}}' },
    { label: 'Status', value: 'Open' },
  ],
  cta: { label: 'View Ticket', href: '{{frontendUrl}}/tickets/{{ticketId}}' },
  text: 'Your ticket "{{title}}" has been created.',
});
