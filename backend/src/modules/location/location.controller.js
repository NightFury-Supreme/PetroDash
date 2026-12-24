const locationService = require('./location.service');
const { extractUserId } = require('../../utils/controllerHelpers');

class LocationController {
  async getPublicLocations(req, res, next) {
    try {
      const userId = extractUserId(req);
      const locations = await locationService.getPublicLocations(userId);
      return res.json(locations);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new LocationController();
