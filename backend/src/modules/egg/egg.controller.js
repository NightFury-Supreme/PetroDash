const eggService = require('./egg.service');
const { extractUserId } = require('../../utils/controllerHelpers');

class EggController {
  async getPublicEggs(req, res, next) {
    try {
      const userId = extractUserId(req);
      const eggs = await eggService.getPublicEggs(userId);
      return res.json(eggs);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new EggController();
