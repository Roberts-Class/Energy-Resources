/* ==========================================================================
   ENERGY QUEST: THE JOURNEY TO POWER CITY
   World Definitions & Balanced Mixed-Vocabulary Encounter Generator
   Every destination mixes renewable AND non-renewable vocabulary.
   ========================================================================== */
(function (global) {
  'use strict';

  const WORLDS = [
    {
      id: 'green-forest',
      name: 'Green Forest',
      zh: '綠意森林',
      tagline: 'Sunlit canopy & wooden bridges',
      biome: 'forest',
      badgeColor: '#22c55e',
      mapPos: { x: 145, y: 395 },
      palette: {
        skyTop: '#38bdf8',
        skyMid: '#bae6fd',
        skyBot: '#fef3c7',
        sunColor: '#fde047',
        cloudColor: '#ffffff',
        farHill: '#3b8270',
        midHill: '#2d7d4f',
        nearHill: '#1f6a3c',
        groundTop: '#4ade80',
        groundMid: '#854d0e',
        groundBot: '#5c340b',
        accent: '#facc15',
        water: '#38bdf8',
        particle: 'leaf'
      },
      // Mixed seeds ensure strong thematic blend while staying strictly mixed!
      preferredMix: ['solar-energy', 'coal', 'biomass-energy', 'nuclear-energy']
    },
    {
      id: 'windy-coast',
      name: 'Windy Coast',
      zh: '風鳴海岸',
      tagline: 'Sparkling waves & sea breezes',
      biome: 'coast',
      badgeColor: '#06b6d4',
      mapPos: { x: 245, y: 205 },
      palette: {
        skyTop: '#0284c7',
        skyMid: '#67e8f9',
        skyBot: '#fef9c3',
        sunColor: '#fde68a',
        cloudColor: '#f8fafc',
        farHill: '#0ea5e9',
        midHill: '#0284c7',
        nearHill: '#0369a1',
        groundTop: '#fde68a',
        groundMid: '#d97706',
        groundBot: '#92400e',
        accent: '#22d3ee',
        water: '#0ea5e9',
        particle: 'spray'
      },
      preferredMix: ['offshore-wind-farm', 'oil', 'hydropower', 'offshore-wind-turbine']
    },
    {
      id: 'waterfall-valley',
      name: 'Waterfall Valley',
      zh: '瀑布山谷',
      tagline: 'Misty falls & stone arches',
      biome: 'valley',
      badgeColor: '#3b82f6',
      mapPos: { x: 425, y: 392 },
      palette: {
        skyTop: '#2563eb',
        skyMid: '#93c5fd',
        skyBot: '#dcfce7',
        sunColor: '#fef08a',
        cloudColor: '#eff6ff',
        farHill: '#4f7ea8',
        midHill: '#2f6c78',
        nearHill: '#1d5b4c',
        groundTop: '#34d399',
        groundMid: '#475569',
        groundBot: '#334155',
        accent: '#60a5fa',
        water: '#38bdf8',
        particle: 'mist'
      },
      preferredMix: ['hydropower', 'fossil-fuels', 'onshore-wind-power', 'natural-gas']
    },
    {
      id: 'mountain-pass',
      name: 'Mountain Pass',
      zh: '群山隘口',
      tagline: 'Snowy peaks & cliff cables',
      biome: 'mountain',
      badgeColor: '#8b5cf6',
      mapPos: { x: 485, y: 170 },
      palette: {
        skyTop: '#4f46e5',
        skyMid: '#a5b4fc',
        skyBot: '#fce7f3',
        sunColor: '#fde68a',
        cloudColor: '#f5f3ff',
        farHill: '#64748b',
        midHill: '#475569',
        nearHill: '#334155',
        groundTop: '#e2e8f0',
        groundMid: '#64748b',
        groundBot: '#334155',
        accent: '#c4b5fd',
        water: '#7dd3fc',
        particle: 'snow'
      },
      preferredMix: ['onshore-wind-power', 'non-renewable-resource', 'wind-energy', 'coal']
    },
    {
      id: 'underground-cavern',
      name: 'Underground Cavern',
      zh: '地底洞穴',
      tagline: 'Crystal tunnels & mining rails',
      biome: 'cavern',
      badgeColor: '#f59e0b',
      mapPos: { x: 675, y: 405 },
      palette: {
        skyTop: '#1e1b4b',
        skyMid: '#312e81',
        skyBot: '#4c1d95',
        sunColor: '#38bdf8',
        cloudColor: '#6366f1',
        farHill: '#3730a3',
        midHill: '#3b2f63',
        nearHill: '#2e1f47',
        groundTop: '#f59e0b',
        groundMid: '#57534e',
        groundBot: '#292524',
        accent: '#38bdf8',
        water: '#22d3ee',
        particle: 'sparkle'
      },
      preferredMix: ['fossil-fuels', 'natural-gas', 'wind-energy', 'non-renewable-resource']
    },
    {
      id: 'volcano-island',
      name: 'Volcano Island',
      zh: '火山群島',
      tagline: 'Glowing vents & lava rivers',
      biome: 'volcano',
      badgeColor: '#ef4444',
      mapPos: { x: 745, y: 195 },
      palette: {
        skyTop: '#7c2d12',
        skyMid: '#ea580c',
        skyBot: '#fde047',
        sunColor: '#fef08a',
        cloudColor: '#fed7aa',
        farHill: '#7f1d1d',
        midHill: '#57261f',
        nearHill: '#3f221d',
        groundTop: '#f97316',
        groundMid: '#44403c',
        groundBot: '#1c1917',
        accent: '#fb923c',
        water: '#ef4444',
        particle: 'ember'
      },
      preferredMix: ['geothermal-energy', 'nuclear-energy', 'offshore-wind-turbine', 'oil']
    },
    {
      id: 'power-city',
      name: 'Power City',
      zh: '能源之城',
      tagline: 'Futuristic sky-rails & towers',
      biome: 'city',
      badgeColor: '#ec4899',
      mapPos: { x: 930, y: 295 },
      palette: {
        skyTop: '#0f172a',
        skyMid: '#1d4ed8',
        skyBot: '#67e8f9',
        sunColor: '#fde047',
        cloudColor: '#cbd5e1',
        farHill: '#1e293b',
        midHill: '#0f172a',
        nearHill: '#1e3a5f',
        groundTop: '#38bdf8',
        groundMid: '#334155',
        groundBot: '#0f172a',
        accent: '#f472b6',
        water: '#06b6d4',
        particle: 'citylight'
      },
      preferredMix: ['renewable-energy', 'non-renewable-energy', 'solar-energy', 'nuclear-energy']
    }
  ];

  // Visual trails drawn on the illustrated world map connecting destinations freely
  const MAP_ROUTES = [
    ['green-forest', 'windy-coast'],
    ['green-forest', 'waterfall-valley'],
    ['windy-coast', 'mountain-pass'],
    ['waterfall-valley', 'mountain-pass'],
    ['waterfall-valley', 'underground-cavern'],
    ['mountain-pass', 'volcano-island'],
    ['underground-cavern', 'volcano-island'],
    ['underground-cavern', 'power-city'],
    ['volcano-island', 'power-city'],
    ['windy-coast', 'waterfall-valley']
  ];

  function shuffle(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  /**
   * Generates a randomized MIXED encounter list for a chosen world.
   * Guarantees both renewable AND non-renewable items appear in every run,
   * never separating worlds into renewable-only or non-renewable-only.
   */
  function generateWorldEncounters(worldId, count, includeCategories) {
    const vocab = global.EnergyQuest.getVocabPool(includeCategories);
    const targetCount = Math.max(4, Math.min(count || 6, vocab.length));

    const world = getWorldById(worldId) || WORLDS[0];
    const renewablePool = shuffle(vocab.filter(function (v) { return v.category === 'renewable'; }));
    const nonRenewablePool = shuffle(vocab.filter(function (v) { return v.category === 'non-renewable'; }));
    const windPool = shuffle(vocab.filter(function (v) { return v.isWindPower; }));

    const chosenIds = new Set();
    const chosen = [];

    function tryAdd(item) {
      if (!item || chosenIds.has(item.id) || chosen.length >= targetCount) return false;
      chosenIds.add(item.id);
      chosen.push(item);
      return true;
    }

    // Seed 2 renewable and 2 non-renewable items from world flavor or shuffled pools
    const prefRenewable = shuffle(
      world.preferredMix
        .map(global.EnergyQuest.getVocabById)
        .filter(function (v) { return v && (includeCategories || v.type === 'core') && v.category === 'renewable'; })
    );
    const prefNonRenewable = shuffle(
      world.preferredMix
        .map(global.EnergyQuest.getVocabById)
        .filter(function (v) { return v && (includeCategories || v.type === 'core') && v.category === 'non-renewable'; })
    );

    let rAdded = 0;
    let nAdded = 0;
    const minEach = Math.min(2, Math.floor(targetCount / 2));

    // Add from preferred mix first (random subset so every play feels fresh!)
    prefRenewable.slice(0, 1).forEach(function (item) { if (tryAdd(item)) rAdded++; });
    prefNonRenewable.slice(0, 1).forEach(function (item) { if (tryAdd(item)) nAdded++; });

    // Ensure at least 1 wind power item in each journey
    if (windPool.length > 0 && !chosen.some(function (v) { return v.isWindPower; })) {
      if (tryAdd(windPool[0])) rAdded++;
    }

    // Fill guaranteed renewable & non-renewable balance
    for (let i = 0; i < renewablePool.length && rAdded < minEach; i++) {
      if (tryAdd(renewablePool[i])) rAdded++;
    }
    for (let i = 0; i < nonRenewablePool.length && nAdded < minEach; i++) {
      if (tryAdd(nonRenewablePool[i])) nAdded++;
    }

    // Fill remaining slots from shuffled union while keeping a healthy mix
    const remainder = shuffle(vocab.filter(function (v) { return !chosenIds.has(v.id); }));
    for (let i = 0; i < remainder.length && chosen.length < targetCount; i++) {
      tryAdd(remainder[i]);
    }

    // Always randomize the final encounter order
    return shuffle(chosen);
  }

  /**
   * Generates the Final Challenge: ALL vocabulary items in randomized order.
   */
  function generateFinalChallenge(includeCategories) {
    return shuffle(global.EnergyQuest.getVocabPool(includeCategories));
  }

  /**
   * Special mini-set for category practice terms (Renewable & Non-renewable).
   */
  function generateCategoryPractice() {
    const categories = global.EnergyQuest.VOCABULARY_DB.filter(function (v) {
      return v.type === 'category';
    });
    const extras = shuffle(
      global.EnergyQuest.VOCABULARY_DB.filter(function (v) { return v.type === 'core'; })
    ).slice(0, 2);
    return shuffle(categories.concat(extras));
  }

  function getWorldById(id) {
    return WORLDS.find(function (w) { return w.id === id; }) || null;
  }

  global.EnergyQuest = global.EnergyQuest || {};
  global.EnergyQuest.WORLDS = WORLDS;
  global.EnergyQuest.MAP_ROUTES = MAP_ROUTES;
  global.EnergyQuest.getWorldById = getWorldById;
  global.EnergyQuest.generateWorldEncounters = generateWorldEncounters;
  global.EnergyQuest.generateFinalChallenge = generateFinalChallenge;
  global.EnergyQuest.generateCategoryPractice = generateCategoryPractice;
})(window);
