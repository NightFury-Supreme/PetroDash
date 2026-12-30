const { buildEmailTemplate } = require('./layout');

module.exports = buildEmailTemplate({
  subject: 'Ticket Closed: {{title}}',
  preheader: 'Ticket #{{ticketId}} has been closed.',
  eyebrow: 'Support Update',
  title: 'Ticket closed',
  statusLabel: 'Closed',
  accent: 'neutral',
  paragraphs: [
    'Your support ticket <strong>{{title}}</strong> has been marked as closed.',
  ],
  detailsTitle: 'Ticket Details',
  details: [
    { label: 'Ticket ID', value: '#{{ticketId}}', mono: true },
    { label: 'Category', value: '{{category}}' },
    { label: 'Priority', value: '{{priority}}' },
    { label: 'Status', value: 'Closed' },
  ],
  notice: {
    tone: 'neutral',
    title: 'Final status',
    body: 'No further action is required. If you need help again, open a new ticket anytime.',
  },
  cta: { label: 'View Ticket', href: '{{frontendUrl}}/tickets/{{ticketId}}' },
  text: 'Your ticket "{{title}}" has been closed.',
});
