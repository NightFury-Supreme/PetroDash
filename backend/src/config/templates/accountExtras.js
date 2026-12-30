const { buildEmailTemplate } = require('./layout');

module.exports = {
  oauthLinked: buildEmailTemplate({
    subject: 'Security Notice: {{provider}} account linked',
    preheader: 'Your {{provider}} account is now linked.',
    eyebrow: 'Security Notice',
    title: 'Account linked',
    statusLabel: 'Linked',
    accent: 'green',
    paragraphs: [
      'Your <strong>{{provider}}</strong> account has been linked to your {{siteName}} profile. You can now use it to sign in.',
    ],
    detailsTitle: 'Details',
    details: [
      { label: 'Provider', value: '{{provider}}' },
      { label: 'Linked Account', value: '{{accountLabel}}' },
    ],
    cta: { label: 'Linked Accounts', href: '{{actionUrl}}' },
    text: 'Your {{provider}} account ({{accountLabel}}) was linked to {{siteName}}.',
  }),

  oauthUnlinked: buildEmailTemplate({
    subject: 'Security Notice: {{provider}} account unlinked',
    preheader: 'Your {{provider}} account was unlinked.',
    eyebrow: 'Security Notice',
    title: 'Account unlinked',
    statusLabel: 'Unlinked',
    accent: 'amber',
    paragraphs: [
      'Your <strong>{{provider}}</strong> account has been unlinked from your {{siteName}} profile.',
    ],
    detailsTitle: 'Details',
    details: [
      { label: 'Provider', value: '{{provider}}' },
      { label: 'Action', value: 'Unlinked by User' },
    ],
    cta: { label: 'Linked Accounts', href: '{{actionUrl}}' },
    text: 'Your {{provider}} account was unlinked from {{siteName}}.',
  }),

  panelPasswordReset: buildEmailTemplate({
    subject: 'Security Notice: Panel password reset',
    preheader: 'Your Pterodactyl panel password was reset.',
    eyebrow: 'Security Notice',
    title: 'Panel credentials updated',
    statusLabel: 'Updated',
    accent: 'blue',
    paragraphs: [
      'Your Pterodactyl game panel password was reset from {{siteName}}. For security reasons, your new password is never sent by email.',
    ],
    cta: { label: 'Panel Credentials', href: '{{actionUrl}}' },
    text: 'Your Pterodactyl panel password was reset from {{siteName}}.',
  }),

  ticketReopened: buildEmailTemplate({
    subject: 'Ticket Reopened: #{{ticketNumber}} — {{ticketSubject}}',
    preheader: 'Ticket #{{ticketNumber}} is open again.',
    eyebrow: 'Support Update',
    title: 'Ticket reopened',
    statusLabel: 'Open',
    accent: 'blue',
    paragraphs: [
      'Support ticket <strong>#{{ticketNumber}}</strong> ({{ticketSubject}}) has been reopened and is active again.',
    ],
    detailsTitle: 'Ticket Details',
    details: [
      { label: 'Ticket ID', value: '#{{ticketNumber}}', mono: true },
      { label: 'Subject', value: '{{ticketSubject}}' },
      { label: 'Status', value: 'Open' },
    ],
    cta: { label: 'View Ticket', href: '{{actionUrl}}' },
    text: 'Ticket #{{ticketNumber}} ({{ticketSubject}}) has been reopened.',
  }),

  giftRedeemed: buildEmailTemplate({
    subject: 'Gift Code Redeemed: {{code}}',
    preheader: 'Gift code {{code}} applied to your account.',
    eyebrow: 'Reward Received',
    title: 'Gift redeemed',
    statusLabel: 'Applied',
    accent: 'green',
    paragraphs: [
      'You redeemed gift code <strong>{{code}}</strong> on {{siteName}}.',
    ],
    detailsTitle: 'Rewards Applied',
    details: [
      { label: 'Gift Code', value: '{{code}}', mono: true },
      { label: 'Rewards', value: '{{rewardsSummary}}' },
    ],
    cta: { label: 'Open Dashboard', href: '{{frontendUrl}}' },
    text: 'Gift code {{code}} redeemed! Rewards: {{rewardsSummary}}.',
  }),

  referralRewardEarned: buildEmailTemplate({
    subject: 'You Earned +{{coinsEarned}} Referral Coins!',
    preheader: '+{{coinsEarned}} coins earned from a referral.',
    eyebrow: 'Referral Reward',
    title: 'Referral bonus earned',
    statusLabel: 'Earned',
    accent: 'green',
    paragraphs: [
      'Someone signed up using your referral code on {{siteName}} and you earned a bonus.',
    ],
    detailsTitle: 'Reward Details',
    details: [
      { label: 'Coins Earned', value: '+{{coinsEarned}}', mono: true },
      { label: 'New Balance', value: '{{newBalance}} coins', mono: true },
    ],
    cta: { label: 'View Referrals', href: '{{actionUrl}}' },
    text: 'You earned +{{coinsEarned}} coins from a referral! New balance: {{newBalance}} coins.',
  }),
};
