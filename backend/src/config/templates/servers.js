const { buildEmailTemplate } = require('./layout');

module.exports = {
  serverRenewed: buildEmailTemplate({
    subject: 'Server Renewed: {{serverName}}',
    preheader: '{{serverName}} renewed for +{{hoursAdded}}h.',
    eyebrow: 'Renewal Confirmation',
    title: 'Server renewed',
    statusLabel: 'Active',
    accent: 'green',
    paragraphs: [
      'Your server <strong>{{serverName}}</strong> has been renewed successfully.',
    ],
    detailsTitle: 'Renewal Details',
    details: [
      { label: 'Server', value: '{{serverName}}' },
      { label: 'Added Time', value: '+{{hoursAdded}} hours' },
      { label: 'Coins Charged', value: '{{costCoins}}' },
      { label: 'New Expiry', value: '{{expiresAt}}' },
      { label: 'Remaining Balance', value: '{{newBalance}} coins' },
    ],
    cta: { label: 'Open Server', href: '{{actionUrl}}' },
    text: 'Server {{serverName}} renewed for +{{hoursAdded}}h ({{costCoins}} coins). New expiry: {{expiresAt}}.',
  }),

  serverRenewedByAdmin: buildEmailTemplate({
    subject: 'Server Extended by Staff: {{serverName}}',
    preheader: 'Staff extended {{serverName}} by +{{hoursAdded}}h.',
    eyebrow: 'Renewal Update',
    title: 'Server renewal extended',
    statusLabel: 'Extended',
    accent: 'blue',
    paragraphs: [
      'An administrator extended renewal time for <strong>{{serverName}}</strong> at no charge.',
    ],
    detailsTitle: 'Extension Details',
    details: [
      { label: 'Server', value: '{{serverName}}' },
      { label: 'Added Time', value: '+{{hoursAdded}} hours' },
      { label: 'New Expiry', value: '{{expiresAt}}' },
      { label: 'Unsuspended', value: '{{unsuspended}}' },
    ],
    cta: { label: 'Open Server', href: '{{actionUrl}}' },
    text: 'Staff extended server {{serverName}} by +{{hoursAdded}}h (free). New expiry: {{expiresAt}}. Unsuspended: {{unsuspended}}.',
  }),

  serverRenewalReminder: buildEmailTemplate({
    subject: 'Renewal Reminder: {{serverName}} expires in {{timeLeft}}',
    preheader: '{{serverName}} expires in {{timeLeft}}.',
    eyebrow: 'Renewal Reminder',
    title: 'Server renewal due soon',
    statusLabel: 'Due Soon',
    accent: 'amber',
    paragraphs: [
      'Your server <strong>{{serverName}}</strong> needs to be renewed soon to avoid automatic suspension.',
    ],
    detailsTitle: 'Expiry Details',
    details: [
      { label: 'Server', value: '{{serverName}}' },
      { label: 'Time Remaining', value: '{{timeLeft}}' },
      { label: 'Expires At', value: '{{expiresAt}}' },
      { label: 'Renewal Cost', value: '{{costCoins}} coins' },
    ],
    notice: {
      tone: 'amber',
      title: 'Avoid downtime',
      body: 'Renew before the deadline so your players and data stay online uninterrupted.',
    },
    cta: { label: 'Renew Server', href: '{{actionUrl}}' },
    text: 'Reminder: server {{serverName}} expires in {{timeLeft}} ({{expiresAt}}). Renewal cost: {{costCoins}} coins.',
  }),

  serverSuspendedRenewal: buildEmailTemplate({
    subject: 'Server Suspended (Renewal Expired): {{serverName}}',
    preheader: '{{serverName}} was suspended due to expired renewal.',
    eyebrow: 'Server Suspended',
    title: 'Renewal expired',
    statusLabel: 'Suspended',
    accent: 'red',
    paragraphs: [
      'Your server <strong>{{serverName}}</strong> was suspended because its renewal period expired.',
    ],
    detailsTitle: 'Server Details',
    details: [
      { label: 'Server', value: '{{serverName}}' },
      { label: 'Reason', value: 'Renewal Expired' },
      { label: 'Previous Expiry', value: '{{expiresAt}}' },
    ],
    notice: {
      tone: 'amber',
      title: 'Restore access',
      body: 'Renew your server from the dashboard to unsuspend it immediately. Your files stay safe during the grace period.',
    },
    cta: { label: 'Renew Now', href: '{{actionUrl}}' },
    text: 'Server {{serverName}} was suspended because renewal expired ({{expiresAt}}). Renew in your dashboard to restore access.',
  }),

  serverSuspendedAdmin: buildEmailTemplate({
    subject: 'Server Suspended: {{serverName}}',
    preheader: '{{serverName}} has been suspended.',
    eyebrow: 'Server Status',
    title: 'Server suspended',
    statusLabel: 'Suspended',
    accent: 'red',
    paragraphs: [
      'Your server <strong>{{serverName}}</strong> on {{siteName}} has been suspended.',
    ],
    detailsTitle: 'Suspension Details',
    details: [
      { label: 'Server', value: '{{serverName}}' },
      { label: 'Reason', value: '{{reason}}' },
      { label: 'Until', value: '{{until}}' },
    ],
    cta: { label: 'View Server', href: '{{actionUrl}}' },
    text: 'Server {{serverName}} was suspended. Reason: {{reason}}. Until: {{until}}.',
  }),

  serverUnsuspended: buildEmailTemplate({
    subject: 'Server Unsuspended: {{serverName}}',
    preheader: '{{serverName}} is active again.',
    eyebrow: 'Server Status',
    title: 'Server restored',
    statusLabel: 'Active',
    accent: 'green',
    paragraphs: [
      'Your server <strong>{{serverName}}</strong> is active again and ready to start.',
    ],
    detailsTitle: 'Restoration Details',
    details: [
      { label: 'Server', value: '{{serverName}}' },
      { label: 'Source', value: '{{source}}' },
      { label: 'Renewal Expiry', value: '{{expiresAt}}' },
    ],
    cta: { label: 'Manage Server', href: '{{actionUrl}}' },
    text: 'Server {{serverName}} has been unsuspended ({{source}}). Renewal expiry: {{expiresAt}}.',
  }),

  serverLowBalance: buildEmailTemplate({
    subject: 'Low Balance Warning: ~{{hoursLeft}}h Runtime Remaining',
    preheader: 'Estimated runtime remaining: ~{{hoursLeft}} hours.',
    eyebrow: 'Pay-As-You-Go Alert',
    title: 'Balance running low',
    statusLabel: 'Low Balance',
    accent: 'amber',
    paragraphs: [
      'Your coin balance on {{siteName}} is running low based on your active Pay-As-You-Go servers.',
    ],
    detailsTitle: 'Usage Snapshot',
    details: [
      { label: 'Current Balance', value: '{{balance}} coins' },
      { label: 'Burn Rate', value: '{{hourlyRate}} coins/hr' },
      { label: 'Estimated Runtime', value: '~{{hoursLeft}} hours' },
      { label: 'Running Servers', value: '{{runningCount}}' },
    ],
    notice: {
      tone: 'amber',
      title: 'Top up to stay online',
      body: 'When your coin balance reaches zero, running Pay-As-You-Go servers are automatically stopped.',
    },
    cta: { label: 'Top Up Coins', href: '{{actionUrl}}' },
    text: 'Low balance warning: {{balance}} coins left (~{{hoursLeft}}h at {{hourlyRate}} coins/hr). Top up to keep servers running.',
  }),

  serverStoppedLowBalance: buildEmailTemplate({
    subject: 'Server Stopped (Insufficient Coins): {{serverName}}',
    preheader: '{{serverName}} stopped because your balance hit zero.',
    eyebrow: 'Balance Exhausted',
    title: 'Server stopped',
    statusLabel: 'Stopped',
    accent: 'red',
    paragraphs: [
      'Your Pay-As-You-Go server <strong>{{serverName}}</strong> was stopped because your coin balance ran out.',
    ],
    detailsTitle: 'Details',
    details: [
      { label: 'Server', value: '{{serverName}}' },
      { label: 'Balance', value: '{{balance}} coins' },
      { label: 'Reason', value: 'Insufficient Coins' },
    ],
    cta: { label: 'Add Credits', href: '{{actionUrl}}' },
    text: 'Server {{serverName}} was stopped because your coin balance was exhausted ({{balance}} coins).',
  }),

  serverCreationFailed: buildEmailTemplate({
    subject: 'Server Creation Failed: {{serverName}}',
    preheader: 'We could not finish creating {{serverName}}.',
    eyebrow: 'Provisioning Error',
    title: 'Could not create server',
    statusLabel: 'Failed',
    accent: 'red',
    paragraphs: [
      'We could not finish provisioning <strong>{{serverName}}</strong>. Any reserved resources or upfront charges have been returned where applicable.',
    ],
    detailsTitle: 'Error Details',
    details: [
      { label: 'Server', value: '{{serverName}}' },
      { label: 'Reason', value: '{{reason}}' },
    ],
    cta: { label: 'Open Dashboard', href: '{{frontendUrl}}' },
    text: 'Creation failed for server {{serverName}}. Reason: {{reason}}.',
  }),

  serverDeletedByAdmin: buildEmailTemplate({
    subject: 'Server Deleted by Staff: {{serverName}}',
    preheader: '{{serverName}} was deleted by an administrator.',
    eyebrow: 'Server Removed',
    title: 'Server deleted',
    statusLabel: 'Deleted',
    accent: 'red',
    paragraphs: [
      'An administrator permanently deleted your server <strong>{{serverName}}</strong> from {{siteName}}.',
    ],
    detailsTitle: 'Deletion Details',
    details: [
      { label: 'Server', value: '{{serverName}}' },
      { label: 'Reason', value: '{{reason}}' },
    ],
    cta: { label: 'Contact Support', href: '{{actionUrl}}' },
    text: 'Server {{serverName}} was deleted by an administrator. Reason: {{reason}}.',
  }),

  serverTransferred: buildEmailTemplate({
    subject: 'Server Ownership Transferred: {{serverName}}',
    preheader: 'Ownership of {{serverName}} has changed.',
    eyebrow: 'Server Update',
    title: 'Ownership changed',
    statusLabel: 'Transferred',
    accent: 'blue',
    paragraphs: [
      'An administrator transferred ownership of server <strong>{{serverName}}</strong>.',
    ],
    detailsTitle: 'Transfer Summary',
    details: [
      { label: 'Server', value: '{{serverName}}' },
      { label: 'Previous Owner', value: '{{oldOwner}}' },
      { label: 'New Owner', value: '{{newOwner}}' },
      { label: 'Your Role', value: '{{roleNote}}' },
    ],
    cta: { label: 'Open Dashboard', href: '{{frontendUrl}}' },
    text: 'Ownership of server {{serverName}} was transferred from {{oldOwner}} to {{newOwner}}.',
  }),

  serverResourcesUpdated: buildEmailTemplate({
    subject: 'Server Resources Updated: {{serverName}}',
    preheader: 'Resource limits updated for {{serverName}}.',
    eyebrow: 'Server Update',
    title: 'Resources modified',
    statusLabel: 'Updated',
    accent: 'blue',
    paragraphs: [
      'An administrator updated the resource limits for <strong>{{serverName}}</strong>.',
    ],
    detailsTitle: 'Updated Specs',
    detailsLayout: 'grid',
    details: [
      { label: 'CPU', value: '{{cpu}}' },
      { label: 'Memory', value: '{{ram}}' },
      { label: 'Disk', value: '{{disk}}' },
      { label: 'Backups', value: '{{backups}}' },
      { label: 'Databases', value: '{{databases}}' },
      { label: 'Ports', value: '{{allocations}}' },
    ],
    cta: { label: 'View Server', href: '{{actionUrl}}' },
    text: 'Resources updated for {{serverName}}: CPU {{cpu}}, RAM {{ram}}, Disk {{disk}}.',
  }),

  serverReinstalled: buildEmailTemplate({
    subject: 'Server Reinstall Started: {{serverName}}',
    preheader: 'A reinstall has started on {{serverName}}.',
    eyebrow: 'Server Update',
    title: 'Server reinstalling',
    statusLabel: 'Installing',
    accent: 'amber',
    paragraphs: [
      'A reinstall was triggered for <strong>{{serverName}}</strong>. The server will be temporarily unavailable while setup completes.',
    ],
    detailsTitle: 'Details',
    details: [
      { label: 'Server', value: '{{serverName}}' },
      { label: 'Triggered By', value: '{{actorNote}}' },
    ],
    cta: { label: 'View Server Status', href: '{{actionUrl}}' },
    text: 'Reinstall started for server {{serverName}} ({{actorNote}}).',
  }),
};
