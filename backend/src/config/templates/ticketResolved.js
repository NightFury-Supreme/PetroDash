const { buildEmailTemplate } = require('./layout');

module.exports = buildEmailTemplate({
  subject: 'Ticket Resolved: {{title}}',
  preheader: 'Ticket #{{ticketId}} has been marked resolved.',
  eyebrow: 'Support Update',
  title: 'Ticket resolved',
  statusLabel: 'Resolved',
  accent: 'blue',
  paragraphs: [
    'Your support ticket <strong>{{title}}</strong> has been marked as resolved.',
  ],
  detailsTitle: 'Ticket Details',
  details: [
    { label: 'Ticket ID', value: '#{{ticketId}}', mono: true },
    { label: 'Category', value: '{{category}}' },
    { label: 'Priority', value: '{{priority}}' },
    { label: 'Status', value: 'Resolved' },
  ],
  notice: {
    tone: 'blue',
    title: 'Need more help?',
    body: 'If you are still experiencing issues, you can reopen this ticket from your dashboard at any time.',
  },
  cta: { label: 'View Ticket', href: '{{frontendUrl}}/tickets/{{ticketId}}' },
  text: 'Your ticket "{{title}}" has been resolved.',
});
