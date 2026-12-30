const { buildEmailTemplate } = require('./layout');

module.exports = {
  subscriptionActivated: buildEmailTemplate({
    subject: 'Subscription Activated: {{planName}}',
    preheader: '{{planName}} ({{interval}}) subscription is active.',
    eyebrow: 'Subscription Active',
    title: 'Subscription started',
    statusLabel: 'Active',
    accent: 'green',
    paragraphs: [
      'Your recurring subscription to <strong>{{planName}}</strong> is active on {{siteName}}. Your resources are available immediately.',
    ],
    detailsTitle: 'Subscription Summary',
    details: [
      { label: 'Plan', value: '{{planName}}' },
      { label: 'Billing Cycle', value: '{{interval}}' },
      { label: 'Amount Paid', value: '{{amount}}' },
      { label: 'Next Billing Date', value: '{{nextBillingAt}}' },
      { label: 'Invoice ID', value: '{{invoiceId}}', mono: true },
      { label: 'Payment Method', value: '{{paymentMethod}}' },
      { label: 'Subscription ID', value: '{{subscriptionId}}', mono: true },
      { label: 'Transaction ID', value: '{{transactionId}}', mono: true },
    ],
    notice: {
      tone: 'green',
      title: 'Invoice attached',
      body: 'A PDF invoice for your first billing cycle is attached to this email.',
    },
    cta: { label: 'Manage Subscription', href: '{{actionUrl}}' },
    text: 'Subscription {{planName}} ({{interval}}) activated. Paid {{amount}}. Next billing: {{nextBillingAt}}. Invoice: {{invoiceId}}.',
  }),

  subscriptionCharged: buildEmailTemplate({
    subject: 'Subscription Renewed (Cycle #{{cycleNumber}}): {{planName}}',
    preheader: 'Auto-charge receipt for {{planName}} cycle #{{cycleNumber}}.',
    eyebrow: 'Auto-Charge Receipt',
    title: 'Subscription renewed',
    statusLabel: 'Paid',
    accent: 'green',
    paragraphs: [
      'Your recurring subscription for <strong>{{planName}}</strong> automatically renewed for cycle <strong>#{{cycleNumber}}</strong>.',
    ],
    detailsTitle: 'Renewal Receipt',
    details: [
      { label: 'Plan', value: '{{planName}}' },
      { label: 'Cycle', value: '#{{cycleNumber}} ({{interval}})' },
      { label: 'Amount Charged', value: '{{amount}}' },
      { label: 'Next Billing Date', value: '{{nextBillingAt}}' },
      { label: 'Invoice ID', value: '{{invoiceId}}', mono: true },
      { label: 'Payment Method', value: '{{paymentMethod}}' },
      { label: 'Subscription ID', value: '{{subscriptionId}}', mono: true },
      { label: 'Transaction ID', value: '{{transactionId}}', mono: true },
    ],
    notice: {
      tone: 'green',
      title: 'Invoice attached',
      body: 'A PDF copy of this renewal invoice is attached for your records.',
    },
    cta: { label: 'View Subscriptions', href: '{{actionUrl}}' },
    text: 'Your {{planName}} subscription renewed (cycle #{{cycleNumber}}) for {{amount}}. Next billing: {{nextBillingAt}}. Invoice: {{invoiceId}}.',
  }),

  subscriptionPaymentFailed: buildEmailTemplate({
    subject: 'Action Required: Subscription Payment Failed ({{planName}})',
    preheader: 'Renewal charge failed for {{planName}}.',
    eyebrow: 'Billing Warning',
    title: 'Renewal payment failed',
    statusLabel: 'Past Due',
    accent: 'red',
    paragraphs: [
      'We could not process the recurring payment for <strong>{{planName}}</strong>. Your subscription is now past due.',
    ],
    detailsTitle: 'Subscription Details',
    details: [
      { label: 'Plan', value: '{{planName}}' },
      { label: 'Subscription ID', value: '{{subscriptionId}}', mono: true },
      { label: 'Provider', value: '{{paymentMethod}}' },
      { label: 'Status', value: 'Past Due' },
    ],
    notice: {
      tone: 'red',
      title: 'Update your payment method',
      body: 'Update your payment details with your provider to avoid losing plan benefits and server resources.',
    },
    cta: { label: 'Manage Subscription', href: '{{actionUrl}}' },
    text: 'Recurring payment failed for subscription {{planName}} ({{subscriptionId}}). Please check your payment method.',
  }),

  subscriptionPaused: buildEmailTemplate({
    subject: 'Subscription Paused: {{planName}}',
    preheader: 'Your {{planName}} subscription has been paused.',
    eyebrow: 'Subscription Update',
    title: 'Subscription paused',
    statusLabel: 'Paused',
    accent: 'amber',
    paragraphs: [
      'Your recurring subscription for <strong>{{planName}}</strong> has been paused {{actorNote}}.',
    ],
    detailsTitle: 'Subscription Details',
    details: [
      { label: 'Plan', value: '{{planName}}' },
      { label: 'Subscription ID', value: '{{subscriptionId}}', mono: true },
      { label: 'Provider', value: '{{paymentMethod}}' },
      { label: 'Status', value: 'Paused' },
    ],
    cta: { label: 'View Subscriptions', href: '{{actionUrl}}' },
    text: 'Your subscription {{planName}} ({{subscriptionId}}) was paused {{actorNote}}.',
  }),

  subscriptionResumed: buildEmailTemplate({
    subject: 'Subscription Resumed: {{planName}}',
    preheader: 'Auto-billing is active again for {{planName}}.',
    eyebrow: 'Subscription Update',
    title: 'Subscription resumed',
    statusLabel: 'Active',
    accent: 'green',
    paragraphs: [
      'Your recurring subscription for <strong>{{planName}}</strong> has been resumed {{actorNote}} and automatic billing is active again.',
    ],
    detailsTitle: 'Subscription Details',
    details: [
      { label: 'Plan', value: '{{planName}}' },
      { label: 'Subscription ID', value: '{{subscriptionId}}', mono: true },
      { label: 'Next Billing Date', value: '{{nextBillingAt}}' },
      { label: 'Status', value: 'Active' },
    ],
    cta: { label: 'View Subscriptions', href: '{{actionUrl}}' },
    text: 'Your subscription {{planName}} ({{subscriptionId}}) was resumed {{actorNote}}.',
  }),

  subscriptionCanceled: buildEmailTemplate({
    subject: 'Subscription Canceled: {{planName}}',
    preheader: 'Your {{planName}} subscription has been canceled.',
    eyebrow: 'Subscription Update',
    title: 'Subscription canceled',
    statusLabel: 'Canceled',
    accent: 'red',
    paragraphs: [
      'Your recurring subscription for <strong>{{planName}}</strong> has been canceled {{actorNote}}.',
    ],
    detailsTitle: 'Subscription Details',
    details: [
      { label: 'Plan', value: '{{planName}}' },
      { label: 'Subscription ID', value: '{{subscriptionId}}', mono: true },
      { label: 'Cancellation Mode', value: '{{cancelMode}}' },
      { label: 'Access Until', value: '{{accessUntil}}' },
    ],
    cta: { label: 'Open Store', href: '{{actionUrl}}' },
    text: 'Your subscription {{planName}} ({{subscriptionId}}) was canceled {{actorNote}}. Mode: {{cancelMode}}. Access until: {{accessUntil}}.',
  }),

  subscriptionExpired: buildEmailTemplate({
    subject: 'Subscription Expired: {{planName}}',
    preheader: 'Your {{planName}} subscription has ended.',
    eyebrow: 'Subscription Status',
    title: 'Subscription expired',
    statusLabel: 'Expired',
    accent: 'amber',
    paragraphs: [
      'Your recurring subscription for <strong>{{planName}}</strong> has ended and will no longer renew automatically.',
    ],
    detailsTitle: 'Subscription Details',
    details: [
      { label: 'Plan', value: '{{planName}}' },
      { label: 'Subscription ID', value: '{{subscriptionId}}', mono: true },
      { label: 'Ended At', value: '{{endedAt}}' },
    ],
    cta: { label: 'Browse Plans', href: '{{actionUrl}}' },
    text: 'Your subscription {{planName}} ({{subscriptionId}}) expired at {{endedAt}}.',
  }),
};
