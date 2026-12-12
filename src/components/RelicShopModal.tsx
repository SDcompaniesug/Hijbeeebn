import { useState } from 'react';
import { Check, Coins, Lock, Magnet, Shield, Sparkles, TrendingUp, X } from 'lucide-react';
import { getUpgradeCost } from '../game/storage';
import {
  CharacterId,
  CHARACTERS,
  SaveData,
  UPGRADES,
  UpgradeKey,
} from '../game/types';

interface RelicShopModalProps {
  tab: 'explorers' | 'relics';
  onTabChange: (tab: 'explorers' | 'relics') => void;
  saveData: SaveData;
  onSelectCharacter: (id: CharacterId) => void;
  onUnlockCharacter: (id: CharacterId, cost: number) => void;
  onBuyUpgrade: (key: UpgradeKey, cost: number) => void;
  onClose: () => void;
}

const UPGRADE_ICONS: Record<UpgradeKey, typeof Magnet> = {
  magnet: Magnet,
  shield: Shield,
  boost: Sparkles,
  multiplier: TrendingUp,
};

function PortraitAvatar({ src, name, fallbackHex }: { src: string; name: string; fallbackHex: number }) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className="w-16 h-16 rounded-xl border border-white/15 overflow-hidden shrink-0 flex items-center justify-center"
      style={{ backgroundColor: `#${fallbackHex.toString(16).padStart(6, '0')}` }}
    >
      {!failed ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <span className="font-display text-lg font-bold text-white">{name.slice(0, 1)}</span>
      )}
    </div>
  );
}

export function RelicShopModal({
  tab,
  onTabChange,
  saveData,
  onSelectCharacter,
  onUnlockCharacter,
  onBuyUpgrade,
  onClose,
}: RelicShopModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-end sm:items-center justify-center bg-black/70 p-3 sm:p-6 pointer-events-auto">
      <div className="w-full max-w-2xl max-h-[86vh] flex flex-col bg-[#16120e] border border-[#d4a843]/30 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2 bg-[#0e0b09] p-1 rounded-lg border border-white/10">
            <button
              type="button"
              onClick={() => onTabChange('explorers')}
              className={`px-4 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'explorers'
                  ? 'bg-[#d4a843] text-[#14100c]'
                  : 'text-[#c9bda8] hover:text-white'
              }`}
            >
              Explorers
            </button>
            <button
              type="button"
              onClick={() => onTabChange('relics')}
              className={`px-4 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'relics'
                  ? 'bg-[#d4a843] text-[#14100c]'
                  : 'text-[#c9bda8] hover:text-white'
              }`}
            >
              Relic Upgrades
            </button>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-[#f6c445] font-mono-num">
              <Coins className="w-4 h-4" />
              <span>{saveData.coins.toLocaleString()}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Armory"
              className="w-11 h-11 flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/10 text-[#f5efe6] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto p-5 space-y-3">
          {tab === 'explorers' ? (
            <div className="grid grid-cols-1 gap-3">
              {CHARACTERS.map((char) => {
                const unlocked = saveData.unlockedCharacters.includes(char.id);
                const selected = saveData.selectedCharacter === char.id;
                const canAfford = saveData.coins >= char.cost;

                return (
                  <div
                    key={char.id}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border transition-colors ${
                      selected
                        ? 'bg-[#211a12] border-[#d4a843]'
                        : 'bg-[#1b1611] border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <PortraitAvatar
                        src={char.avatarUrl}
                        name={char.name}
                        fallbackHex={char.jacketColor}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-[#b8a991]">
                          <span>{char.title}</span>
                          {selected && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#f6c445] font-semibold">Active</span>
                            </>
                          )}
                        </div>
                        <h3 className="font-display text-lg font-bold text-[#f5efe6] leading-snug">
                          {char.name}
                        </h3>
                        <p className="text-sm text-[#a69882] mt-0.5 leading-relaxed">
                          {char.description}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 flex sm:justify-end">
                      {unlocked ? (
                        <button
                          type="button"
                          onClick={() => onSelectCharacter(char.id)}
                          disabled={selected}
                          className={`min-h-[44px] px-5 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            selected
                              ? 'bg-[#10b981]/20 text-[#34d399] border border-[#10b981]/40 cursor-default'
                              : 'bg-[#d4a843] text-[#14100c] hover:bg-[#e5ba56]'
                          }`}
                        >
                          {selected ? (
                            <>
                              <Check className="w-4 h-4" />
                              <span>Selected</span>
                            </>
                          ) : (
                            <span>Select</span>
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onUnlockCharacter(char.id, char.cost)}
                          disabled={!canAfford}
                          className={`min-h-[44px] px-5 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                            canAfford
                              ? 'bg-[#d4a843] text-[#14100c] hover:bg-[#e5ba56] cursor-pointer'
                              : 'bg-white/5 text-[#7c705e] border border-white/10 cursor-not-allowed'
                          }`}
                        >
                          <Lock className="w-4 h-4" />
                          <span className="font-mono-num">{char.cost} Coins</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {UPGRADES.map((upg) => {
                const level = saveData.upgrades[upg.key] || 1;
                const isMax = level >= upg.maxLevel;
                const cost = getUpgradeCost(upg.key, level);
                const canAfford = !isMax && saveData.coins >= cost;
                const Icon = UPGRADE_ICONS[upg.key];

                return (
                  <div
                    key={upg.key}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-[#1b1611] border border-white/10"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-lg bg-[#261f16] border border-[#d4a843]/30 flex items-center justify-center text-[#f6c445] shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-[#b8a991]">
                          <span className="font-mono-num">
                            Level {level}/{upg.maxLevel}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{isMax ? 'Mastered' : 'Active Relic'}</span>
                        </div>
                        <h3 className="font-display text-base font-bold text-[#f5efe6] mt-0.5">
                          {upg.name}
                        </h3>
                        <p className="text-sm text-[#a69882] mt-0.5">{upg.description}</p>
                        <div className="flex items-center gap-1.5 mt-2.5">
                          {Array.from({ length: upg.maxLevel }).map((_, i) => (
                            <span
                              key={i}
                              className={`h-1.5 w-6 rounded-sm ${
                                i < level ? 'bg-[#d4a843]' : 'bg-white/10'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 flex sm:justify-end">
                      {isMax ? (
                        <span className="min-h-[44px] px-4 py-2 rounded-lg bg-[#10b981]/15 border border-[#10b981]/35 text-[#34d399] text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap">
                          <Check className="w-4 h-4" />
                          Maxed
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onBuyUpgrade(upg.key, cost)}
                          disabled={!canAfford}
                          className={`min-h-[44px] px-5 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                            canAfford
                              ? 'bg-[#d4a843] text-[#14100c] hover:bg-[#e5ba56] cursor-pointer'
                              : 'bg-white/5 text-[#7c705e] border border-white/10 cursor-not-allowed'
                          }`}
                        >
                          <Coins className="w-4 h-4" />
                          <span className="font-mono-num">{cost}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
