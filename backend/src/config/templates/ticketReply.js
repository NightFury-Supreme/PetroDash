const { buildEmailTemplate } = require('./layout');

module.exports = buildEmailTemplate({
  subject: 'New Reply: {{title}}',
  preheader: 'Support replied to ticket #{{ticketId}}.',
  eyebrow: 'Support Update',
  title: 'New reply received',
  statusLabel: '{{status}}',
  statusColor: '{{statusColor}}',
  accent: 'orange',
  paragraphs: [
    'Our support team replied to your ticket <strong>{{title}}</strong>.',
  ],
  detailsTitle: 'Ticket Details',
  details: [
    { label: 'Ticket ID', value: '#{{ticketId}}', mono: true },
    { label: 'Category', value: '{{category}}' },
    { label: 'Priority', value: '{{priority}}' },
    { label: 'Status', value: '{{status}}' },
  ],
  quoteBox: {
    label: 'Reply Preview',
    value: '{{snippet}}',
  },
  cta: { label: 'View Full Reply', href: '{{frontendUrl}}/tickets/{{ticketId}}' },
  text: 'New reply to your ticket "{{title}}": {{snippet}}',
});
