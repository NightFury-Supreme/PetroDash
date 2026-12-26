const general = require('./settings.general.service');
const integrations = require('./settings.integrations.service');
const billing = require('./settings.billing.service');

module.exports = {
  ...general,
  ...integrations,
  ...billing,
};
