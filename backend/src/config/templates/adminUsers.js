const { buildEmailTemplate } = require('./layout');

module.exports = {
  accountUnbanned: buildEmailTemplate({
    subject: 'Your {{siteName}} account has been unbanned',
    preheader: 'Your {{siteName}} account access has been restored.',
    eyebrow: 'Account Status',
    title: 'Access restored',
    statusLabel: 'Active',
    accent: 'green',
    paragraphs: [
      'An administrator lifted the ban on your {{siteName}} account. You can now sign in and manage your servers again.',
    ],
    detailsTitle: 'Status',
    details: [
      { label: 'Account', value: '{{username}}' },
      { label: 'Status', value: 'Active' },
    ],
    cta: { label: 'Sign In', href: '{{frontendUrl}}' },
    text: 'Your {{siteName}} account has been unbanned and access is restored.',
  }),

  accountRoleChanged: buildEmailTemplate({
    subject: 'Your {{siteName}} account role changed',
    preheader: 'Your account role changed from {{oldRole}} to {{newRole}}.',
    eyebrow: 'Account Update',
    title: 'Role updated',
    statusLabel: 'Updated',
    accent: 'blue',
    paragraphs: [
      'An administrator updated the permission role on your {{siteName}} account.',
    ],
    detailsTitle: 'Role Change',
    details: [
      { label: 'Previous Role', value: '{{oldRole}}' },
      { label: 'New Role', value: '{{newRole}}' },
    ],
    cta: { label: 'Open Dashboard', href: '{{frontendUrl}}' },
    text: 'Your {{siteName}} role was changed from {{oldRole}} to {{newRole}}.',
  }),

  passwordChangedByAdmin: buildEmailTemplate({
    subject: 'Security Alert: Your password was updated by staff',
    preheader: 'Your account password was updated by an administrator.',
    eyebrow: 'Security Alert',
    title: 'Password updated',
    statusLabel: 'Alert',
    accent: 'amber',
    paragraphs: [
      'An administrator reset or updated the password for your {{siteName}} account. For your safety, the password is not included here.',
    ],
    notice: {
      tone: 'amber',
      title: "Didn't request this?",
      body: 'Contact support immediately and enable two-factor authentication.',
    },
    cta: { label: 'Security Settings', href: '{{actionUrl}}' },
    text: 'An administrator updated your {{siteName}} password. Contact support immediately if unexpected.',
  }),

  twoFactorResetByAdmin: buildEmailTemplate({
    subject: 'Security Alert: Two-factor authentication reset',
    preheader: '2FA was reset on your {{siteName}} account.',
    eyebrow: 'Security Alert',
    title: '2FA disabled by staff',
    statusLabel: 'Alert',
    accent: 'amber',
    paragraphs: [
      'An administrator disabled two-factor authentication (2FA) on your {{siteName}} account.',
    ],
    notice: {
      tone: 'amber',
      title: 'Re-enable protection',
      body: 'Sign in and set up two-factor authentication again from your profile security settings.',
    },
    cta: { label: 'Security Settings', href: '{{actionUrl}}' },
    text: 'An administrator reset/disabled 2FA on your {{siteName}} account. Please re-enable it.',
  }),

  oauthUnlinkedByAdmin: buildEmailTemplate({
    subject: 'Security Alert: {{provider}} account unlinked by staff',
    preheader: 'Your {{provider}} account was unlinked by staff.',
    eyebrow: 'Security Alert',
    title: 'Account unlinked',
    statusLabel: 'Unlinked',
    accent: 'amber',
    paragraphs: [
      'An administrator unlinked your <strong>{{provider}}</strong> account from your {{siteName}} profile.',
    ],
    detailsTitle: 'Details',
    details: [
      { label: 'Provider', value: '{{provider}}' },
      { label: 'Action', value: 'Unlinked by Administrator' },
    ],
    cta: { label: 'Linked Accounts', href: '{{actionUrl}}' },
    text: 'An administrator unlinked your {{provider}} account from {{siteName}}.',
  }),

  sessionsRevokedByAdmin: buildEmailTemplate({
    subject: 'Security Alert: All sessions signed out',
    preheader: 'All active sessions were signed out by staff.',
    eyebrow: 'Security Alert',
    title: 'Sessions revoked',
    statusLabel: 'Alert',
    accent: 'amber',
    paragraphs: [
      'An administrator signed out all active devices and browser sessions on your {{siteName}} account. Sign in again to continue.',
    ],
    cta: { label: 'Sign In', href: '{{frontendUrl}}' },
    text: 'All active sessions on your {{siteName}} account were revoked by an administrator.',
  }),

  coinsAdjustedByAdmin: buildEmailTemplate({
    subject: 'Balance Updated: {{delta}} coins',
    preheader: 'Your coin balance was adjusted by {{delta}}.',
    eyebrow: 'Balance Update',
    title: 'Coins adjusted',
    statusLabel: 'Updated',
    accent: 'blue',
    paragraphs: [
      'An administrator adjusted the coin balance on your {{siteName}} account.',
    ],
    detailsTitle: 'Balance Summary',
    details: [
      { label: 'Change', value: '{{delta}} coins', mono: true },
      { label: 'Previous Balance', value: '{{oldBalance}} coins', mono: true },
      { label: 'New Balance', value: '{{newBalance}} coins', mono: true },
      { label: 'Note', value: '{{reason}}' },
    ],
    cta: { label: 'Open Dashboard', href: '{{frontendUrl}}' },
    text: 'Coins adjusted by {{delta}} (old: {{oldBalance}}, new: {{newBalance}}). Note: {{reason}}.',
  }),

  resourcesAdjustedByAdmin: buildEmailTemplate({
    subject: 'Account Resource Limits Updated',
    preheader: 'Your account resource limits were updated by staff.',
    eyebrow: 'Account Update',
    title: 'Resources adjusted',
    statusLabel: 'Updated',
    accent: 'blue',
    paragraphs: [
      'An administrator updated the resource limits on your {{siteName}} account.',
    ],
    detailsTitle: 'Updated Quota',
    details: [
      { label: 'Summary', value: '{{changesSummary}}' },
    ],
    cta: { label: 'Open Dashboard', href: '{{frontendUrl}}' },
    text: 'Your {{siteName}} resource limits were updated: {{changesSummary}}.',
  }),
};
