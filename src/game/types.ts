export type GamePhase = 'menu' | 'playing' | 'paused' | 'gameover';

export type CharacterId = 'kaelen' | 'sera' | 'tarek';

export type PowerUpType = 'magnet' | 'shield' | 'boost' | 'multiplier';

export type UpgradeKey = 'magnet' | 'shield' | 'boost' | 'multiplier';

export interface CharacterConfig {
  id: CharacterId;
  name: string;
  title: string;
  cost: number;
  avatarUrl: string;
  jacketColor: number;
  pantsColor: number;
  accentColor: number;
  skinColor: number;
  hairColor: number;
  outfitStyle: 'pinstripe' | 'pink_knit' | 'navy_wrap';
  description: string;
}

export interface UpgradeConfig {
  key: UpgradeKey;
  name: string;
  description: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
}

export interface SaveData {
  coins: number;
  highScore: number;
  bestDistance: number;
  totalRuns: number;
  unlockedCharacters: CharacterId[];
  selectedCharacter: CharacterId;
  upgrades: Record<UpgradeKey, number>;
  muted: boolean;
  tiltEnabled: boolean;
}

export interface ActivePowerUp {
  type: PowerUpType;
  remaining: number;
  duration: number;
}

export interface HudSnapshot {
  score: number;
  distance: number;
  runCoins: number;
  multiplier: number;
  speedRatio: number;
  dangerTimer: number;
  hasShield: boolean;
  activePowerUps: ActivePowerUp[];
  turnHint: 'left' | 'right' | 'choice' | null;
  deathReason: string;
  biomeName: string;
}

export const CHARACTERS: CharacterConfig[] = [
  {
    id: 'kaelen',
    name: 'Malik',
    title: 'Pinstripe Runner',
    cost: 0,
    avatarUrl: '/assets/aistudio/file_00000000dbd082109cfe180c04daf117_50fb028d.png',
    jacketColor: 0x383b42,
    pantsColor: 0x222428,
    accentColor: 0xd4a843,
    skinColor: 0x855237,
    hairColor: 0x161414,
    outfitStyle: 'pinstripe',
    description: 'Open charcoal pinstriped button-down shirt, natural curls, and dark trousers.',
  },
  {
    id: 'sera',
    name: 'Amara',
    title: 'Sanctum Sprinter',
    cost: 0,
    avatarUrl: '/assets/aistudio/367d32ea-548b-4de6-91bf-2c3917dac6fc_0_watermark_8ad62736.jpg',
    jacketColor: 0xf4c4cf,
    pantsColor: 0x2b2c30,
    accentColor: 0xf9dce3,
    skinColor: 0x74462f,
    hairColor: 0x181515,
    outfitStyle: 'pink_knit',
    description: 'Pastel pink knit sweater with ruffled lace collar and dark pleated skirt.',
  },
  {
    id: 'tarek',
    name: 'Zayd',
    title: 'Hooded Nomad',
    cost: 0,
    avatarUrl: '/assets/aistudio/IMG_20260620_100128_072_406b2b5f.jpg',
    jacketColor: 0xf0f2f5,
    pantsColor: 0x25272b,
    accentColor: 0x2d4059,
    skinColor: 0x623b26,
    hairColor: 0x141212,
    outfitStyle: 'navy_wrap',
    description: 'Draped slate-navy cloth headwrap over shoulders and crisp white sleeveless tank.',
  },
];

export const UPGRADES: UpgradeConfig[] = [
  {
    key: 'magnet',
    name: 'Idol Magnet',
    description: 'Extends coin attraction radius and magnet duration.',
    maxLevel: 5,
    baseCost: 100,
    costStep: 120,
  },
  {
    key: 'shield',
    name: 'Jade Aegis',
    description: 'Extends protective barrier duration against obstacles.',
    maxLevel: 5,
    baseCost: 120,
    costStep: 140,
  },
  {
    key: 'boost',
    name: 'Solar Sprint',
    description: 'Boosts speed surge duration with automatic turn guidance.',
    maxLevel: 5,
    baseCost: 150,
    costStep: 160,
  },
  {
    key: 'multiplier',
    name: 'Golden Blessing',
    description: 'Increases permanent base score multiplier by +1 per level.',
    maxLevel: 5,
    baseCost: 180,
    costStep: 200,
  },
];
