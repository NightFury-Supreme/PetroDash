const DEFAULT_REFERRALS = {
  referrerCoins: 20,
  referredCoins: 10,
  customCodeMinInvites: 10,
};

const DEFAULT_EARN_LINKVERTISE = {
  enabled: false,
  coins: 5,
  cooldownSeconds: 3600,
  waitSeconds: 10,
  maxClaimsPerDay: 5,
  url: '',
  antiBypassToken: '',
};

const DEFAULT_EARN_DISCORD = {
  enabled: false,
  coins: 25,
  inviteUrl: '',
  guildId: '',
  botToken: '',
};

const DEFAULT_RATES_PER_HOUR = {
  memoryPerGb: 0.2,
  cpuPer100Percent: 0.2,
  diskPerGb: 0.02,
  backups: 0.05,
  databases: 0.05,
  allocations: 0.05,
};

const DEFAULT_SHOP_PRESETS = [
  { key: 'diskMb', name: 'Disk', unit: 'MB', amountPerUnit: 1024, pricePerUnit: 15, description: 'Increase disk space (in MB)' },
  { key: 'memoryMb', name: 'Memory', unit: 'MB', amountPerUnit: 512, pricePerUnit: 50, description: 'Increase memory (in MB)' },
  { key: 'cpuPercent', name: 'CPU', unit: '%', amountPerUnit: 10, pricePerUnit: 15, description: 'Increase CPU percentage' },
  { key: 'backups', name: 'Backups', unit: 'count', amountPerUnit: 1, pricePerUnit: 25, description: 'Increase backup slots' },
  { key: 'databases', name: 'Databases', unit: 'count', amountPerUnit: 1, pricePerUnit: 25, description: 'Increase database slots' },
  { key: 'allocations', name: 'Ports', unit: 'count', amountPerUnit: 1, pricePerUnit: 25, description: 'Increase port allocations' },
  { key: 'serverSlots', name: 'Server Slots', unit: 'count', amountPerUnit: 1, pricePerUnit: 100, description: 'Increase the number of servers you can create' },
];

module.exports = {
  DEFAULT_REFERRALS,
  DEFAULT_EARN_LINKVERTISE,
  DEFAULT_EARN_DISCORD,
  DEFAULT_RATES_PER_HOUR,
  DEFAULT_SHOP_PRESETS,
};
