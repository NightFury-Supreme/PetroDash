const userPlansService = require('./userPlans.service');
const { extractUserId, setPrivateNoCache } = require('../../utils/controllerHelpers');

class UserPlansController {
  async getActivePlans(req, res, next) {
    try {
      setPrivateNoCache(res);
      const userIdentifier = extractUserId(req);
      const list = await userPlansService.getActivePlans(userIdentifier);
      return res.json(list);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new UserPlansController();
