import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Coins,
  Download,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Smartphone,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { RelicShopModal } from './components/RelicShopModal';
import { usePWAInstall } from './hooks/usePWAInstall';
import { loadSaveData, persistSaveData } from './game/storage';
import { TempleRunEngine } from './game/TempleRunEngine';
import {
  CharacterId,
  CHARACTERS,
  GamePhase,
  HudSnapshot,
  PowerUpType,
  SaveData,
  UpgradeKey,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  distance: 0,
  runCoins: 0,
  multiplier: 1,
  speedRatio: 0,
  dangerTimer: 0,
  hasShield: false,
  activePowerUps: [],
  turnHint: null,
  deathReason: '',
  biomeName: 'Jungle Causeway',
};

const POWERUP_LABELS: Record<PowerUpType, { label: string; color: string }> = {
  magnet: { label: 'Magnet', color: 'bg-sky-400' },
  shield: { label: 'Aegis', color: 'bg-emerald-400' },
  boost: { label: 'Solar Sprint', color: 'bg-amber-400' },
  multiplier: { label: '2x Blessing', color: 'bg-fuchsia-400' },
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TempleRunEngine | null>(null);

  const [saveData, setSaveData] = useState<SaveData>(() => loadSaveData());
  const [phase, setPhase] = useState<GamePhase>('menu');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [shopTab, setShopTab] = useState<'explorers' | 'relics' | null>(null);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [showIOSInstall, setShowIOSInstall] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const saveRef = useRef(saveData);
  saveRef.current = saveData;

  const commitSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSaveData((prev) => {
      const next = updater(prev);
      persistSaveData(next);
      engineRef.current?.updateSaveData(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new TempleRunEngine(container, saveRef.current, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onPhaseChange: (nextPhase) => setPhase(nextPhase),
      onGameOver: (finalScore, dist, runCoins, reason) => {
        const prev = saveRef.current;
        const beatRecord = finalScore > prev.highScore;
        setIsNewRecord(beatRecord);
        setHud((h) => ({
          ...h,
          score: finalScore,
          distance: dist,
          runCoins,
          deathReason: reason,
        }));
        commitSave((cur) => ({
          ...cur,
          coins: cur.coins + runCoins,
          highScore: Math.max(cur.highScore, finalScore),
          bestDistance: Math.max(cur.bestDistance, dist),
          totalRuns: cur.totalRuns + 1,
        }));
      },
    });

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [commitSave]);

  const handleToggleMute = () => {
    commitSave((prev) => ({ ...prev, muted: !prev.muted }));
  };

  const handleToggleTilt = async () => {
    const next = !saveRef.current.tiltEnabled;
    if (next && engineRef.current) {
      const granted = await engineRef.current.enableMotionTilt();
      commitSave((prev) => ({ ...prev, tiltEnabled: granted }));
    } else {
      commitSave((prev) => ({ ...prev, tiltEnabled: false }));
    }
  };

  const handleSelectCharacter = (id: CharacterId) => {
    commitSave((prev) => ({ ...prev, selectedCharacter: id }));
  };

  const handleUnlockCharacter = (id: CharacterId, cost: number) => {
    commitSave((prev) => {
      if (prev.coins < cost || prev.unlockedCharacters.includes(id)) return prev;
      return {
        ...prev,
        coins: prev.coins - cost,
        unlockedCharacters: [...prev.unlockedCharacters, id],
        selectedCharacter: id,
      };
    });
  };

  const handleBuyUpgrade = (key: UpgradeKey, cost: number) => {
    commitSave((prev) => {
      const curLvl = prev.upgrades[key] || 1;
      if (prev.coins < cost || curLvl >= 5) return prev;
      return {
        ...prev,
        coins: prev.coins - cost,
        upgrades: {
          ...prev.upgrades,
          [key]: curLvl + 1,
        },
      };
    });
  };

  const selectedExplorer =
    CHARACTERS.find((c) => c.id === saveData.selectedCharacter) || CHARACTERS[0];

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0e0c0a] text-[#f5efe6]">
      {/* Dedicated WebGL Mount Container (Zero React children inside) */}
      <div ref={mountRef} className="fixed inset-0 z-0" />

      {/* Top HUD Bar (Playing / Paused) */}
      {(phase === 'playing' || phase === 'paused') && (
        <header className="fixed top-0 inset-x-0 z-10 flex items-start justify-between gap-4 px-4 pt-4 sm:px-6 sm:pt-5 pointer-events-none">
          <div className="bg-[#14110e]/85 border border-[#d4a843]/25 rounded-xl px-4 py-2.5 pointer-events-auto">
            <div className="font-mono-num text-2xl sm:text-3xl font-bold leading-none text-[#f5efe6]">
              {hud.score.toLocaleString()}
            </div>
            <div className="mt-1.5 flex items-center gap-2 text-xs text-[#c4b59d]">
              <span className="font-mono-num">{hud.distance}m</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num text-[#f6c445]">{hud.multiplier}x</span>
              <span aria-hidden="true" className="hidden sm:inline">
                ·
              </span>
              <span className="hidden sm:inline">{hud.biomeName}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pointer-events-auto">
            <div className="h-11 px-3.5 rounded-xl bg-[#14110e]/85 border border-[#d4a843]/25 flex items-center gap-2">
              <Coins className="w-4 h-4 text-[#f6c445]" />
              <span className="font-mono-num text-base font-bold text-[#f6c445]">
                {hud.runCoins}
              </span>
            </div>

            <button
              type="button"
              onClick={handleToggleTilt}
              aria-label={saveData.tiltEnabled ? 'Disable motion tilt' : 'Enable motion tilt'}
              title={saveData.tiltEnabled ? 'Motion Tilt: On' : 'Motion Tilt: Off'}
              className={`w-11 h-11 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                saveData.tiltEnabled
                  ? 'bg-[#d4a843]/20 border-[#d4a843] text-[#f6c445]'
                  : 'bg-[#14110e]/85 border-white/15 text-[#c4b59d] hover:border-[#d4a843]/50'
              }`}
            >
              <Smartphone className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={saveData.muted ? 'Unmute audio' : 'Mute audio'}
              className="w-11 h-11 rounded-xl bg-[#14110e]/85 border border-white/15 flex items-center justify-center text-[#f5efe6] hover:border-[#d4a843]/50 transition-colors cursor-pointer"
            >
              {saveData.muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() =>
                phase === 'playing' ? engineRef.current?.pauseRun() : engineRef.current?.resumeRun()
              }
              aria-label={phase === 'playing' ? 'Pause game' : 'Resume game'}
              className="w-11 h-11 rounded-xl bg-[#14110e]/85 border border-white/15 flex items-center justify-center text-[#f5efe6] hover:border-[#d4a843]/50 transition-colors cursor-pointer"
            >
              {phase === 'playing' ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
            </button>
          </div>
        </header>
      )}

      {/* Subtle Corner Turn Prompt + Active Power-Up Timers */}
      {phase === 'playing' && (
        <div className="fixed bottom-5 inset-x-0 z-10 flex flex-col items-center gap-3 px-4 pointer-events-none">
          {hud.turnHint && (
            <div className="px-4 py-2 rounded-xl bg-[#14110e]/90 border border-[#d4a843]/50 text-[#f6c445] text-sm font-semibold flex items-center gap-2 shadow-lg">
              {hud.turnHint === 'left' && (
                <>
                  <ArrowLeft className="w-4 h-4" />
                  <span>Swipe Left to Turn</span>
                </>
              )}
              {hud.turnHint === 'right' && (
                <>
                  <span>Swipe Right to Turn</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
              {hud.turnHint === 'choice' && (
                <>
                  <ArrowLeft className="w-4 h-4" />
                  <span>Fork Ahead · Swipe Left or Right</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </div>
          )}

          {hud.dangerTimer > 0 && (
            <div className="text-xs font-semibold text-[#fb923c] bg-[#14110e]/85 border border-[#fb923c]/35 px-3.5 py-1.5 rounded-lg">
              Guardians Closing In
            </div>
          )}

          {hud.activePowerUps.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {hud.activePowerUps.map((p) => {
                const pct = Math.max(0, Math.min(100, (p.remaining / p.duration) * 100));
                const meta = POWERUP_LABELS[p.type];
                return (
                  <div
                    key={p.type}
                    className="w-32 bg-[#14110e]/90 border border-white/15 rounded-lg px-2.5 py-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#f5efe6]">
                      <span>{meta.label}</span>
                      <span className="font-mono-num text-[#c4b59d]">
                        {p.remaining.toFixed(1)}s
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                      <div className={`h-full ${meta.color}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* First-run subtle swipe/tilt tutorial strip */}
          {hud.distance < 85 && !hud.turnHint && (
            <div className="text-xs text-[#d6c9b4] bg-[#14110e]/80 border border-white/10 px-4 py-2 rounded-xl text-center">
              {saveData.tiltEnabled
                ? 'Tilt phone Left/Right to steer · Swipe corners to turn · Swipe Up/Down to jump & slide'
                : 'Swipe Left/Right to steer & turn · Swipe Up to jump · Swipe Down to slide'}
            </div>
          )}
        </div>
      )}

      {/* Main Title Overlay (Keeps Center 3D Explorer Hero Visible) */}
      {phase === 'menu' && (
        <div className="fixed inset-0 z-10 flex flex-col justify-between p-5 sm:p-8 pointer-events-none">
          {/* Top Bar */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5 pointer-events-auto">
              <img
                src={selectedExplorer.avatarUrl}
                alt={selectedExplorer.name}
                referrerPolicy="no-referrer"
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-cover object-top border border-[#d4a843]/50 shrink-0"
              />
              <div>
                <div className="text-xs font-semibold tracking-wider text-[#d4a843]">
                  Lost Sanctum Expedition
                </div>
                <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-[#f5efe6] tracking-tight leading-none mt-1">
                  Idol Dash
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#c4b59d]">
                  <span className="font-mono-num">Best {saveData.highScore.toLocaleString()}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">{saveData.bestDistance}m</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedExplorer.name}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pointer-events-auto">
              <div className="h-11 px-3.5 rounded-xl bg-[#14110e]/85 border border-[#d4a843]/30 flex items-center gap-2">
                <Coins className="w-4 h-4 text-[#f6c445]" />
                <span className="font-mono-num text-sm font-bold text-[#f6c445]">
                  {saveData.coins.toLocaleString()}
                </span>
              </div>
              <button
                type="button"
                onClick={handleToggleTilt}
                aria-label={saveData.tiltEnabled ? 'Disable motion tilt' : 'Enable motion tilt'}
                title={saveData.tiltEnabled ? 'Motion Tilt: On' : 'Motion Tilt: Off'}
                className={`h-11 px-3 rounded-xl border flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  saveData.tiltEnabled
                    ? 'bg-[#d4a843]/20 border-[#d4a843] text-[#f6c445]'
                    : 'bg-[#14110e]/85 border-white/15 text-[#c4b59d] hover:border-[#d4a843]/50'
                }`}
              >
                <Smartphone className="w-4 h-4" />
                <span className="hidden sm:inline">
                  {saveData.tiltEnabled ? 'Tilt On' : 'Tilt Off'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={saveData.muted ? 'Unmute audio' : 'Mute audio'}
                className="w-11 h-11 rounded-xl bg-[#14110e]/85 border border-white/15 flex items-center justify-center text-[#f5efe6] hover:border-[#d4a843]/50 transition-colors cursor-pointer"
              >
                {saveData.muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Bottom Unified Action Dock */}
          <div className="flex flex-col items-center gap-3 pb-2 sm:pb-4 pointer-events-auto">
            <div className="w-full max-w-md bg-[#14110e]/90 border border-[#d4a843]/30 rounded-2xl p-3 shadow-2xl flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.startRun()}
                className="w-full min-h-[52px] rounded-xl bg-[#d4a843] hover:bg-[#e4b852] active:scale-[0.99] text-[#14100c] font-display text-lg font-extrabold tracking-wide flex items-center justify-center gap-2.5 transition-all cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>Start Run</span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setShopTab('explorers')}
                  className="min-h-[44px] px-4 rounded-xl bg-[#201a14] hover:bg-[#2a221a] border border-white/10 text-sm font-semibold text-[#f5efe6] flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Users className="w-4 h-4 text-[#d4a843]" />
                  <span>Explorers</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShopTab('relics')}
                  className="min-h-[44px] px-4 rounded-xl bg-[#201a14] hover:bg-[#2a221a] border border-white/10 text-sm font-semibold text-[#f5efe6] flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[#d4a843]" />
                  <span>Relic Upgrades</span>
                </button>
              </div>

              {!isInstalled && (isInstallable || isIOS) && (
                <button
                  type="button"
                  onClick={() => (isInstallable ? void install() : setShowIOSInstall(true))}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#1b1611] hover:bg-[#241d17] border border-[#d4a843]/35 text-xs font-semibold text-[#f6c445] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{isInstallable ? 'Install Android App' : 'Install on Home Screen'}</span>
                </button>
              )}
            </div>

            <div className="text-xs text-[#b5a790] text-center">
              Swipe or Arrow / WASD keys · Toggle Tilt icon for mobile motion steering
            </div>
          </div>

          {showIOSInstall && (
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 pointer-events-auto">
              <div className="w-full max-w-sm bg-[#16120e] border border-[#d4a843]/35 rounded-2xl p-5 space-y-3 text-center">
                <h3 className="font-display text-lg font-bold text-[#f5efe6]">Install App</h3>
                <p className="text-sm text-[#c4b59d]">
                  Tap the browser Share button, then choose Add to Home Screen for full-screen play.
                </p>
                <button
                  type="button"
                  onClick={() => setShowIOSInstall(false)}
                  className="w-full min-h-[44px] rounded-xl bg-[#d4a843] text-[#14100c] font-semibold text-sm cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Pause Overlay */}
      {phase === 'paused' && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm bg-[#16120e] border border-[#d4a843]/30 rounded-2xl p-6 shadow-2xl space-y-5 text-center">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#f5efe6]">Run Paused</h2>
              <p className="text-sm text-[#b8a991] mt-1 font-mono-num">
                {hud.score.toLocaleString()} pts · {hud.distance}m
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.resumeRun()}
                className="w-full min-h-[48px] rounded-xl bg-[#d4a843] hover:bg-[#e5ba56] text-[#14100c] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Resume Run</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startRun()}
                className="w-full min-h-[44px] rounded-xl bg-[#201a14] hover:bg-[#2b231b] border border-white/10 text-[#f5efe6] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="w-full min-h-[44px] rounded-xl bg-transparent hover:bg-white/5 border border-white/10 text-[#c4b59d] text-sm font-semibold transition-colors cursor-pointer"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Summary */}
      {phase === 'gameover' && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md bg-[#16120e] border border-[#d4a843]/35 rounded-2xl p-6 shadow-2xl space-y-5">
            <div className="text-center">
              <div className="text-xs font-semibold text-[#fb923c]">
                {hud.deathReason || 'Run Ended'}
              </div>
              <h2 className="font-display text-3xl font-extrabold text-[#f5efe6] mt-1">
                Expedition Over
              </h2>
              {isNewRecord && (
                <div className="mt-1.5 text-xs font-semibold text-[#34d399]">
                  New High Score Recorded
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3 bg-[#100d0a] border border-white/10 rounded-xl p-4 text-center">
              <div>
                <div className="text-xs text-[#a69882]">Score</div>
                <div className="font-mono-num text-xl font-bold text-[#f5efe6] mt-0.5">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#a69882]">Distance</div>
                <div className="font-mono-num text-xl font-bold text-[#f5efe6] mt-0.5">
                  {hud.distance}m
                </div>
              </div>
              <div>
                <div className="text-xs text-[#a69882]">Coins</div>
                <div className="font-mono-num text-xl font-bold text-[#f6c445] mt-0.5">
                  +{hud.runCoins}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-[#b8a991] px-1">
              <span>All-Time Best: {saveData.highScore.toLocaleString()}</span>
              <span className="font-mono-num">Bank: {saveData.coins.toLocaleString()} Coins</span>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.startRun()}
                className="w-full min-h-[50px] rounded-xl bg-[#d4a843] hover:bg-[#e5ba56] text-[#14100c] font-display text-base font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Run Again</span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setShopTab('relics')}
                  className="min-h-[44px] rounded-xl bg-[#201a14] hover:bg-[#2a221a] border border-white/10 text-sm font-semibold text-[#f5efe6] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Shield className="w-4 h-4 text-[#d4a843]" />
                  <span>Upgrades</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.returnToMenu()}
                  className="min-h-[44px] rounded-xl bg-[#201a14] hover:bg-[#2a221a] border border-white/10 text-sm font-semibold text-[#c4b59d] transition-colors cursor-pointer"
                >
                  Main Menu
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Character & Upgrade Shop Modal */}
      {shopTab && (
        <RelicShopModal
          tab={shopTab}
          onTabChange={setShopTab}
          saveData={saveData}
          onSelectCharacter={handleSelectCharacter}
          onUnlockCharacter={handleUnlockCharacter}
          onBuyUpgrade={handleBuyUpgrade}
          onClose={() => setShopTab(null)}
        />
      )}
    </div>
  );
}
