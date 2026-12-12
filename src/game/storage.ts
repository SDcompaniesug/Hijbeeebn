import { SaveData, UpgradeKey } from './types';

const STORAGE_KEY = 'idol_dash_lost_sanctum_save_v1';

const DEFAULT_SAVE: SaveData = {
  coins: 0,
  highScore: 0,
  bestDistance: 0,
  totalRuns: 0,
  unlockedCharacters: ['kaelen', 'sera', 'tarek'],
  selectedCharacter: 'kaelen',
  upgrades: {
    magnet: 1,
    shield: 1,
    boost: 1,
    multiplier: 1,
  },
  muted: false,
  tiltEnabled: false,
};

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, upgrades: { ...DEFAULT_SAVE.upgrades } };
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      ...DEFAULT_SAVE,
      ...parsed,
      unlockedCharacters: ['kaelen', 'sera', 'tarek'],
      upgrades: {
        ...DEFAULT_SAVE.upgrades,
        ...(parsed.upgrades || {}),
      },
    };
  } catch {
    return { ...DEFAULT_SAVE, upgrades: { ...DEFAULT_SAVE.upgrades } };
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota / private mode failures gracefully
  }
}

export function getUpgradeCost(key: UpgradeKey, currentLevel: number): number {
  const baseMap: Record<UpgradeKey, [number, number]> = {
    magnet: [100, 120],
    shield: [120, 140],
    boost: [150, 160],
    multiplier: [180, 200],
  };
  const [base, step] = baseMap[key];
  return base + (currentLevel - 1) * step;
}
