const ShopItem = require('../models/ShopItem');
const { DEFAULT_SHOP_PRESETS } = require('./economyDefaults');

const PRESET_ITEMS = DEFAULT_SHOP_PRESETS;

async function ensureShopPresets() {
  for (const p of PRESET_ITEMS) {
    const exists = await ShopItem.findOne({ key: p.key });
    if (!exists) {
      await ShopItem.create({ ...p, enabled: true, maxPerPurchase: 100 });
    }
  }
}

module.exports = { ensureShopPresets, PRESET_ITEMS };


