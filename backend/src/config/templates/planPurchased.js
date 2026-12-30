const { buildEmailTemplate } = require('./layout');

module.exports = buildEmailTemplate({
  subject: 'Payment Receipt & Plan Activated: {{planName}}',
  preheader: 'Invoice {{invoiceId}} — {{planName}} is now active.',
  eyebrow: 'Payment Confirmation',
  title: 'Plan activated',
  statusLabel: 'Paid',
  accent: 'green',
  paragraphs: [
    'Your purchase of <strong>{{planName}}</strong> is complete. Resources and limits have been applied to your account immediately.',
  ],
  sections: [
    {
      title: 'Order Summary',
      layout: 'rows',
      items: [
        { label: 'Plan', value: '{{planName}}' },
        { label: 'Billing Cycle', value: '{{interval}}' },
        { label: 'Amount Paid', value: '{{amount}}' },
        { label: 'Invoice ID', value: '{{invoiceId}}', mono: true },
        { label: 'Payment Method', value: '{{paymentMethod}}' },
        { label: 'Transaction ID', value: '{{transactionId}}', mono: true },
      ],
    },
    {
      title: 'Included Resources',
      layout: 'grid',
      items: [
        { label: 'CPU', value: '{{cpu}}%' },
        { label: 'Memory', value: '{{ram}} MB' },
        { label: 'Disk', value: '{{disk}} MB' },
        { label: 'Server Slots', value: '{{servers}}' },
        { label: 'Databases', value: '{{databases}}' },
        { label: 'Backups', value: '{{backups}}' },
      ],
    },
  ],
  notice: {
    tone: 'green',
    title: 'Invoice attached',
    body: 'A PDF copy of your invoice is attached to this email for your records.',
  },
  cta: { label: 'Open Dashboard', href: '{{frontendUrl}}' },
  text: 'Thank you for purchasing {{planName}}! Your receipt has been attached to this email.',
});
