const { buildEmailTemplate } = require('./layout');

module.exports = {
  creditTopUp: buildEmailTemplate({
    subject: 'Credit Top-Up Receipt: +{{coinsAdded}} Coins',
    preheader: '+{{coinsAdded}} coins added — Invoice {{invoiceId}}.',
    eyebrow: 'Payment Confirmation',
    title: 'Credits added',
    statusLabel: 'Paid',
    accent: 'green',
    paragraphs: [
      'Your credit top-up is complete. <strong>{{coinsAdded}} coins</strong> have been credited to your {{siteName}} balance.',
    ],
    detailsTitle: 'Top-Up Summary',
    details: [
      { label: 'Amount Paid', value: '{{amount}}' },
      { label: 'Coins Added', value: '+{{coinsAdded}}' },
      { label: 'New Balance', value: '{{newBalance}} coins' },
      { label: 'Invoice ID', value: '{{invoiceId}}', mono: true },
      { label: 'Payment Method', value: '{{paymentMethod}}' },
      { label: 'Transaction ID', value: '{{transactionId}}', mono: true },
    ],
    notice: {
      tone: 'green',
      title: 'Invoice attached',
      body: 'A PDF copy of your top-up invoice is attached to this email for your records.',
    },
    cta: { label: 'Open Dashboard', href: '{{frontendUrl}}' },
    text: 'Your top-up of {{amount}} succeeded. +{{coinsAdded}} coins added. New balance: {{newBalance}} coins. Invoice: {{invoiceId}}.',
  }),

  paymentFailed: buildEmailTemplate({
    subject: 'Payment Failed: {{itemName}}',
    preheader: 'Payment unsuccessful for {{itemName}}.',
    eyebrow: 'Billing Alert',
    title: 'Payment unsuccessful',
    statusLabel: 'Failed',
    accent: 'red',
    paragraphs: [
      'We could not complete your payment for <strong>{{itemName}}</strong>. No credits or services were delivered.',
    ],
    detailsTitle: 'Attempt Details',
    details: [
      { label: 'Item', value: '{{itemName}}' },
      { label: 'Amount', value: '{{amount}}' },
      { label: 'Provider', value: '{{paymentMethod}}' },
      { label: 'Order ID', value: '{{orderId}}', mono: true },
      { label: 'Reason', value: '{{reason}}' },
    ],
    notice: {
      tone: 'amber',
      title: 'Try again',
      body: 'Verify your payment details or select another gateway from the store page.',
    },
    cta: { label: 'Return to Store', href: '{{actionUrl}}' },
    text: 'Your payment for {{itemName}} ({{amount}}) failed. Reason: {{reason}}.',
  }),

  paymentRefunded: buildEmailTemplate({
    subject: 'Refund Issued: {{amount}} ({{invoiceId}})',
    preheader: 'Refund of {{amount}} issued for {{invoiceId}}.',
    eyebrow: 'Refund Confirmation',
    title: 'Payment refunded',
    statusLabel: 'Refunded',
    accent: 'blue',
    paragraphs: [
      'An administrator processed a refund for your payment on {{siteName}}.',
    ],
    detailsTitle: 'Refund Details',
    details: [
      { label: 'Refund Amount', value: '{{amount}}' },
      { label: 'Invoice ID', value: '{{invoiceId}}', mono: true },
      { label: 'Provider', value: '{{paymentMethod}}' },
      { label: 'Refund ID', value: '{{refundId}}', mono: true },
      { label: 'Adjustments', value: '{{adjustmentSummary}}' },
      { label: 'Reason', value: '{{reason}}' },
    ],
    notice: {
      tone: 'blue',
      title: 'Settlement timing',
      body: 'Funds typically return to your original payment method within 3 to 10 business days.',
    },
    cta: { label: 'View Invoices', href: '{{actionUrl}}' },
    text: 'A refund of {{amount}} was issued for invoice {{invoiceId}}. Refund ID: {{refundId}}. Reason: {{reason}}.',
  }),

  planGrantedByAdmin: buildEmailTemplate({
    subject: 'Plan Granted: {{planName}}',
    preheader: '{{planName}} has been added to your account.',
    eyebrow: 'Account Update',
    title: 'New plan added',
    statusLabel: 'Active',
    accent: 'green',
    paragraphs: [
      'An administrator granted the <strong>{{planName}}</strong> plan to your {{siteName}} account.',
    ],
    detailsTitle: 'Plan Summary',
    details: [
      { label: 'Plan', value: '{{planName}}' },
      { label: 'Duration', value: '{{duration}}' },
      { label: 'Expires At', value: '{{expiresAt}}' },
      { label: 'Bonus Coins', value: '{{coinBonus}}' },
      { label: 'Resources', value: '{{resourcesSummary}}' },
    ],
    cta: { label: 'Open Dashboard', href: '{{frontendUrl}}' },
    text: 'An administrator granted plan {{planName}} ({{duration}}, expires {{expiresAt}}) to your account.',
  }),

  planRemovedByAdmin: buildEmailTemplate({
    subject: 'Plan Removed: {{planName}}',
    preheader: '{{planName}} was removed from your account.',
    eyebrow: 'Account Update',
    title: 'Plan removed',
    statusLabel: 'Removed',
    accent: 'amber',
    paragraphs: [
      'An administrator removed <strong>{{planName}}</strong> from your {{siteName}} account.',
    ],
    detailsTitle: 'Details',
    details: [
      { label: 'Plan', value: '{{planName}}' },
      { label: 'Status', value: '{{status}}' },
      { label: 'Note', value: '{{reason}}' },
    ],
    notice: {
      tone: 'amber',
      title: 'Resource limits',
      body: 'Servers exceeding your updated resource limits may be suspended until limits are adjusted.',
    },
    cta: { label: 'Review Account', href: '{{actionUrl}}' },
    text: 'An administrator removed plan {{planName}} from your account. Note: {{reason}}.',
  }),

  planExpired: buildEmailTemplate({
    subject: 'Your Plan Expired: {{planName}}',
    preheader: '{{planName}} has reached the end of its term.',
    eyebrow: 'Plan Status',
    title: 'Plan expired',
    statusLabel: 'Expired',
    accent: 'amber',
    paragraphs: [
      'Your <strong>{{planName}}</strong> plan on {{siteName}} has reached the end of its term and is no longer active.',
    ],
    detailsTitle: 'Plan Details',
    details: [
      { label: 'Plan', value: '{{planName}}' },
      { label: 'Expired At', value: '{{expiresAt}}' },
    ],
    notice: {
      tone: 'amber',
      title: 'Keep your servers running',
      body: 'Purchase a plan or subscribe anytime from the store to restore your resource limits.',
    },
    cta: { label: 'View Plans', href: '{{actionUrl}}' },
    text: 'Your plan {{planName}} expired at {{expiresAt}}.',
  }),
};
