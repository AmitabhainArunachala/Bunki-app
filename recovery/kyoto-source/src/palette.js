// Unified V10 Palette — "Rain, Timber, Paper, Mineral Light"
// Shared across Kyoto/Tokyo City, Celestial Wide Sky, Depth Corridors, and Fractal Worlds.

export const PALETTE = {
  // Display-Space Core Anchors
  aizomeAbyss:   '#020711',
  deepIndigo:    '#07182F',
  rainIndigo:    '#0D2748',
  hanadaBlue:    '#345F91',
  moonlitSlate:  '#7991AE',
  gofunIvory:    '#E5DFD0',
  kinpakuGold:   '#D5B45F',
  paleGoldCore:  '#F0D58D',
  shuVermilion:  '#C74735',
  lanternAmber:  '#D9873F',
  rokushoGreen:  '#3D8873',
  seijiCyan:     '#5799A0',
  fujiViolet:    '#735F8D',

  // Architectural Color-Temperature Lights (Kelvin-matched display tints)
  tempIzakaya:   '#F09A48', // 2200 K warm charcoal/amber
  tempSoba:      '#F4AB5A', // 2350 K warm hinoki amber
  tempBookshop:  '#F5C47C', // 2700 K warm reading lamp
  tempKissaten:  '#F4BF74', // 2750 K amber brass pendant
  tempTea:       '#F7D19A', // 2900 K soft museum spotlight
  tempPharmacy:  '#DCEAE6', // 4100 K crisp clean pharmacy fluorescent
  tempTrain:     '#F2D9AA', // 3900 K warm commuter carriage
  tempMoon:      '#6F96C8', // Blue-hour Kyoto moonlight
};

// Eight Distinct, Coordinated Mineral Pigments (Normalized Perceived Luminance — ZERO Rainbow Neon!)
// Mapped semantically to corpus realms 0..7 (人, 言, 手, 水, 木, 糸, 宀, 一).
export const REALM_MINERAL_PALETTE = [
  '#D5B45F', // 0: 人 people & body — Kinpaku ochre
  '#5C92CE', // 1: 言 speech, heart & mind — Gunjo blue
  '#D26552', // 2: 手 hand & action — Shu vermilion
  '#5FAAB2', // 3: 水 water, fire, earth, sky — Seiji cyan
  '#4CA086', // 4: 木 plants & animals — Rokusho green
  '#947FB8', // 5: 糸 thread, cloth & food — Fuji violet
  '#E09950', // 6: 宀 houses, tools, weapons & roads — Kohaku amber
  '#D6D1C4', // 7: 一 numbers, strokes & marks — Gofun silver-ivory
];
