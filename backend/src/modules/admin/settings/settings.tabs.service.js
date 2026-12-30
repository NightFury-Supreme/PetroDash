const general = require('./settings.general.service');
const integrations = require('./settings.integrations.service');
const billing = require('./settings.billing.service');
const legal = require('./settings.legal.service');
const purge = require('./settings.purge.service');

module.exports = {
  ...general,
  ...integrations,
  ...billing,
  ...legal,
  ...purge,
};
