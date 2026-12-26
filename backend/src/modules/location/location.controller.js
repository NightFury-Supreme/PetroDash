const locationService = require('./location.service');
const { extractUserId, setPrivateNoCache } = require('../../utils/controllerHelpers');

class LocationController {
  async getPublicLocations(req, res, next) {
    try {
      const userId = extractUserId(req);
      const locations = await locationService.getPublicLocations(userId);
      setPrivateNoCache(res);
      return res.json(locations);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new LocationController();
