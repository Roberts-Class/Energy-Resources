/* ==========================================================================
   ENERGY QUEST: THE JOURNEY TO POWER CITY
   Centralized Vocabulary & Image Database
   Uses the EXACT 16 provided PNG filenames (case & spaces preserved).
   No extra vocabulary or alternative answer expressions are added.
   ========================================================================== */
(function (global) {
  'use strict';

  const IMAGE_DIR = 'images/';

  /**
   * VOCABULARY_DB contains:
   *  - 14 final core vocabulary items (groups: 'renewable', 'non-renewable', 'wind')
   *  - 2 category practice terms (group: 'category', type: 'category')
   * Every single entry maps 1-to-1 to an exact provided PNG filename.
   */
  const VOCABULARY_DB = [
    // --- A. RENEWABLE ENERGY – 再生能源 ---
    {
      id: 'solar-energy',
      term: 'Solar energy',
      spokenTarget: 'solar energy',
      zh: '太陽能',
      category: 'renewable',
      categoryLabel: 'Renewable Energy',
      categoryZh: '再生能源',
      type: 'core',
      isFossilFuel: false,
      isWindPower: false,
      image: 'Solar energy.png',
      hint: 'Starts with "S" (2 words) — energy from sunlight and solar panels.',
      reaction: 'solar-gate',
      actionLabel: 'Solar-powered gate opens!',
      tokens: 3
    },
    {
      id: 'wind-energy',
      term: 'Wind energy',
      spokenTarget: 'wind energy',
      zh: '風力能',
      category: 'renewable',
      categoryLabel: 'Renewable Energy',
      categoryZh: '再生能源',
      type: 'core',
      isFossilFuel: false,
      isWindPower: false,
      image: 'Wind energy.png',
      hint: 'Starts with "W" (2 words) — moving air turns big blades.',
      reaction: 'wind-fan',
      actionLabel: 'Giant wind fan clears the path!',
      tokens: 3
    },
    {
      id: 'hydropower',
      term: 'Hydropower',
      spokenTarget: 'hydropower',
      zh: '水力能',
      category: 'renewable',
      categoryLabel: 'Renewable Energy',
      categoryZh: '再生能源',
      type: 'core',
      isFossilFuel: false,
      isWindPower: false,
      image: 'Hydropower.png',
      hint: 'Starts with "H" (1 word) — energy from flowing water and dams.',
      reaction: 'water-bridge',
      actionLabel: 'Water-powered bridge activates!',
      tokens: 3
    },
    {
      id: 'geothermal-energy',
      term: 'Geothermal energy',
      spokenTarget: 'geothermal energy',
      zh: '地熱能',
      category: 'renewable',
      categoryLabel: 'Renewable Energy',
      categoryZh: '再生能源',
      type: 'core',
      isFossilFuel: false,
      isWindPower: false,
      image: 'Geothermal energy.png',
      hint: 'Starts with "G" (2 words) — heat energy from deep underground.',
      reaction: 'geo-station',
      actionLabel: 'Geothermal station lifts the platform!',
      tokens: 4
    },
    {
      id: 'biomass-energy',
      term: 'Biomass energy',
      spokenTarget: 'biomass energy',
      zh: '生質能',
      category: 'renewable',
      categoryLabel: 'Renewable Energy',
      categoryZh: '再生能源',
      type: 'core',
      isFossilFuel: false,
      isWindPower: false,
      image: 'Biomass energy.png',
      hint: 'Starts with "B" (2 words) — energy from plants and organic material.',
      reaction: 'bio-arch',
      actionLabel: 'Bio-energy vines open the glowing arch!',
      tokens: 4
    },

    // --- B. NON-RENEWABLE ENERGY – 不可再生能源 ---
    {
      id: 'non-renewable-resource',
      term: 'Non-renewable resource',
      spokenTarget: 'non-renewable resource',
      zh: '不可再生資源',
      category: 'non-renewable',
      categoryLabel: 'Non-renewable Energy',
      categoryZh: '不可再生能源',
      type: 'core',
      isFossilFuel: false,
      isWindPower: false,
      image: 'Non-renewable resource.png',
      hint: 'Starts with "Non-..." (ends with "r...") — a limited natural supply that runs out.',
      reaction: 'vault-lock',
      actionLabel: 'Vault barrier unlocks!',
      tokens: 4
    },
    {
      id: 'fossil-fuels',
      term: 'Fossil fuels',
      spokenTarget: 'fossil fuels',
      zh: '化石燃料',
      category: 'non-renewable',
      categoryLabel: 'Non-renewable Energy',
      categoryZh: '不可再生能源',
      type: 'core',
      isFossilFuel: true,
      isWindPower: false,
      image: 'Fossil fuels.png',
      hint: 'Starts with "F" (2 words, plural) — coal, oil, and natural gas.',
      reaction: 'fossil-gate',
      actionLabel: 'Heavy rock barrier lifts!',
      tokens: 3
    },
    {
      id: 'coal',
      term: 'COAL',
      spokenTarget: 'coal',
      zh: '煤炭',
      category: 'non-renewable',
      categoryLabel: 'Non-renewable Energy',
      categoryZh: '不可再生能源',
      type: 'core',
      isFossilFuel: true,
      isWindPower: false,
      requiresSentenceFallback: true,
      sentencePrompt: 'This is coal!',
      image: 'COAL.png',
      hint: 'Starts with "C" (1 short word) — dark black rock burned for power. Try: "This is coal!"',
      reaction: 'mining-cart',
      actionLabel: 'Mining cart charges through the tunnel!',
      tokens: 4
    },
    {
      id: 'oil',
      term: 'OIL',
      spokenTarget: 'oil',
      zh: '石油',
      category: 'non-renewable',
      categoryLabel: 'Non-renewable Energy',
      categoryZh: '不可再生能源',
      type: 'core',
      isFossilFuel: true,
      isWindPower: false,
      requiresSentenceFallback: true,
      sentencePrompt: 'This is oil!',
      image: 'OIL.png',
      hint: 'Starts with "O" (1 short word) — dark liquid pumped from underground. Try: "This is oil!"',
      reaction: 'oil-dock',
      actionLabel: 'Pumpjack opens the dock bridge!',
      tokens: 4
    },
    {
      id: 'natural-gas',
      term: 'NATURAL GAS',
      spokenTarget: 'natural gas',
      zh: '天然氣',
      category: 'non-renewable',
      categoryLabel: 'Non-renewable Energy',
      categoryZh: '不可再生能源',
      type: 'core',
      isFossilFuel: true,
      isWindPower: false,
      image: 'NATURAL GAS.png',
      hint: 'Starts with "N" (2 words) — clean-burning gas found underground.',
      reaction: 'gas-airlock',
      actionLabel: 'Blue-flame turbine lifts the airlock!',
      tokens: 3
    },
    {
      id: 'nuclear-energy',
      term: 'Nuclear energy',
      spokenTarget: 'nuclear energy',
      zh: '核能',
      category: 'non-renewable',
      categoryLabel: 'Non-renewable Energy',
      categoryZh: '不可再生能源',
      type: 'core',
      isFossilFuel: false,
      isWindPower: false,
      notFossilFuelNote: 'Non-renewable, but NOT a fossil fuel!',
      image: 'Nuclear energy.png',
      hint: 'Starts with "N" (2 words) — non-renewable, but NOT a fossil fuel.',
      reaction: 'nuclear-station',
      actionLabel: 'Power station activates the sky-bridge!',
      tokens: 4
    },

    // --- C. WIND POWER VOCABULARY ---
    {
      id: 'offshore-wind-farm',
      term: 'Offshore wind farm',
      spokenTarget: 'offshore wind farm',
      zh: '離岸風力發電廠／風場',
      category: 'renewable',
      categoryLabel: 'Wind Power',
      categoryZh: '風力發電',
      type: 'core',
      isFossilFuel: false,
      isWindPower: true,
      windDetail: 'Multiple wind turbines standing in the sea.',
      image: 'Offshore wind farm.png',
      hint: 'Starts with "O" (3 words) — MANY wind turbines standing in the sea.',
      reaction: 'boat-farm',
      actionLabel: 'Explorer boat sails past the wind farm!',
      tokens: 5
    },
    {
      id: 'offshore-wind-turbine',
      term: 'Offshore wind turbine',
      spokenTarget: 'offshore wind turbine',
      zh: '離岸風力機／風機',
      category: 'renewable',
      categoryLabel: 'Wind Power',
      categoryZh: '風力發電',
      type: 'core',
      isFossilFuel: false,
      isWindPower: true,
      windDetail: 'One single wind turbine standing in the sea.',
      image: 'Offshore wind turbine.png',
      hint: 'Starts with "O" (3 words) — ONE single turbine standing in the sea.',
      reaction: 'boat-single',
      actionLabel: 'Sea skiff glides past the turbine!',
      tokens: 5
    },
    {
      id: 'onshore-wind-power',
      term: 'Onshore wind power',
      spokenTarget: 'onshore wind power',
      zh: '陸上風電',
      category: 'renewable',
      categoryLabel: 'Wind Power',
      categoryZh: '風力發電',
      type: 'core',
      isFossilFuel: false,
      isWindPower: true,
      windDetail: 'Wind turbines standing on land.',
      image: 'Onshore wind power.png',
      hint: 'Starts with "On..." (3 words) — wind turbines built ON LAND.',
      reaction: 'cable-car',
      actionLabel: 'Hillside cable car powers up!',
      tokens: 5
    },

    // --- D. CATEGORY PRACTICE TERMS (available for practice) ---
    {
      id: 'renewable-energy',
      term: 'Renewable energy',
      spokenTarget: 'renewable energy',
      zh: '再生能源',
      category: 'renewable',
      categoryLabel: 'Category Term',
      categoryZh: '能源類別',
      type: 'category',
      isFossilFuel: false,
      isWindPower: false,
      image: 'renewable energy.png',
      hint: 'Starts with "R" (2 words) — energy that naturally refills and never runs out.',
      reaction: 'eco-portal',
      actionLabel: 'Energy beacon opens the rainbow bridge!',
      tokens: 4
    },
    {
      id: 'non-renewable-energy',
      term: 'Non-renewable energy',
      spokenTarget: 'non-renewable energy',
      zh: '不可再生能源',
      category: 'non-renewable',
      categoryLabel: 'Category Term',
      categoryZh: '能源類別',
      type: 'category',
      isFossilFuel: false,
      isWindPower: false,
      image: 'Non-renewable energy.png',
      hint: 'Starts with "Non-..." (ends with "e...") — energy from supplies that run out.',
      reaction: 'gear-gate',
      actionLabel: 'Citadel gear gate rotates open!',
      tokens: 4
    }
  ];

  function getImageSrc(entry) {
    return IMAGE_DIR + entry.image;
  }

  function getById(id) {
    return VOCABULARY_DB.find(function (item) {
      return item.id === id;
    }) || null;
  }

  function getPool(includeCategories) {
    return VOCABULARY_DB.filter(function (item) {
      return includeCategories ? true : item.type === 'core';
    });
  }

  /**
   * Asset verification cache so the app can show a clear warning in dev/classroom
   * mode whenever any of the 16 required PNGs is missing from images/.
   */
  const assetStatus = {};
  VOCABULARY_DB.forEach(function (item) {
    assetStatus[item.id] = {
      id: item.id,
      term: item.term,
      filename: item.image,
      path: getImageSrc(item),
      status: 'pending', // 'pending' | 'loaded' | 'missing'
      width: 0,
      height: 0
    };
  });

  function checkAllImages(onUpdate) {
    return new Promise(function (resolve) {
      let remaining = VOCABULARY_DB.length;
      if (remaining === 0) {
        resolve(getAssetReport());
        return;
      }

      VOCABULARY_DB.forEach(function (item) {
        const img = new Image();
        img.onload = function () {
          assetStatus[item.id].status = 'loaded';
          assetStatus[item.id].width = img.naturalWidth;
          assetStatus[item.id].height = img.naturalHeight;
          remaining -= 1;
          if (typeof onUpdate === 'function') onUpdate(getAssetReport());
          if (remaining === 0) resolve(getAssetReport());
        };
        img.onerror = function () {
          assetStatus[item.id].status = 'missing';
          if (typeof console !== 'undefined' && console.warn) {
            console.warn(
              '[Energy Quest] Missing vocabulary image: ' +
              getImageSrc(item) +
              ' (term: "' + item.term + '")'
            );
          }
          remaining -= 1;
          if (typeof onUpdate === 'function') onUpdate(getAssetReport());
          if (remaining === 0) resolve(getAssetReport());
        };
        img.src = getImageSrc(item);
      });
    });
  }

  function getAssetReport() {
    const entries = VOCABULARY_DB.map(function (item) {
      return Object.assign({}, assetStatus[item.id]);
    });
    const loaded = entries.filter(function (e) { return e.status === 'loaded'; }).length;
    const missing = entries.filter(function (e) { return e.status === 'missing'; });
    return {
      total: entries.length,
      loaded: loaded,
      missingCount: missing.length,
      missing: missing,
      entries: entries
    };
  }

  global.EnergyQuest = global.EnergyQuest || {};
  global.EnergyQuest.VOCABULARY_DB = VOCABULARY_DB;
  global.EnergyQuest.getImageSrc = getImageSrc;
  global.EnergyQuest.getVocabById = getById;
  global.EnergyQuest.getVocabPool = getPool;
  global.EnergyQuest.checkAllImages = checkAllImages;
  global.EnergyQuest.getAssetReport = getAssetReport;
})(window);
