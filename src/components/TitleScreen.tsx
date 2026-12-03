import React, { useState } from 'react';
import {
  RefreshCw,
  Play,
  Trash2,
  PlusCircle,
  AlertTriangle,
  X,
} from 'lucide-react';
import { JOB_LICENSES, SHIP_CLASSES } from '../data/commodities';
import {
  Difficulty,
  GalaxySize,
  JobLicense,
  SaveSlotId,
  SaveSlotSummary,
} from '../types/game';
import { formatGameDateWithDay } from '../utils/date';
import { formatSlotLabel, SAVE_SLOT_IDS } from '../utils/saveSlots';
import { soundFX } from '../utils/sound';
import { TradersGuideModal } from './TradersGuideModal';
import { SettingsModal } from './SettingsModal';
import buttonSteelImage from '../assets/images/title_screen/button_steel.png';
import buttonGoldImage from '../assets/images/title_screen/button_gold.png';

const TITLE_ARTWORK_PATH = '/assets/aistudio/image_81491590_50a5f792.jpg';

interface TitleScreenProps {
  slotSummaries: Record<SaveSlotId, SaveSlotSummary | null>;
  mostRecentSlotId: SaveSlotId | null;
  onStartNewGame: (config: {
    targetSlotId: SaveSlotId;
    captainName: string;
    shipName: string;
    seed: string;
    size: GalaxySize;
    difficulty: Difficulty;
    startingShipId: string;
    startingLicense: JobLicense;
  }) => void;
  onContinueSlot: (slotId: SaveSlotId) => void;
  onDeleteSlot: (slotId: SaveSlotId) => void;
}

const RANDOM_SEEDS = [
  'CYGNUS-404',
  'KEPLER-RIFT',
  'AURELIA-9',
  'MERIDIAN-7',
  'VEGA-EXPANSE',
  'DRACO-BELT',
  'HELIOS-REACH',
];

function findFirstEmptySlot(
  summaries: Record<SaveSlotId, SaveSlotSummary | null>
): SaveSlotId {
  return SAVE_SLOT_IDS.find((id) => !summaries[id]) ?? 'slot_1';
}

interface MenuImageButtonProps {
  label: string;
  accent?: 'gold' | 'steel';
  disabled?: boolean;
  onClick: () => void;
}

const MenuImageButton: React.FC<MenuImageButtonProps> = ({
  label,
  accent = 'steel',
  disabled = false,
  onClick,
}) => {
  const isGold = accent === 'gold';

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`group relative block w-full transition-[transform,filter,opacity] duration-150 transform-gpu ${
        disabled
          ? 'opacity-45 cursor-not-allowed'
          : 'cursor-pointer hover:brightness-125 hover:scale-[1.02] active:scale-[0.985]'
      }`}
    >
      <img
        src={isGold ? buttonGoldImage : buttonSteelImage}
        alt=""
        aria-hidden="true"
        className="block w-full h-auto pointer-events-none select-none"
      />
      <span
        className={`absolute inset-0 z-10 flex items-center justify-center px-[13%] font-bold tracking-[0.12em] uppercase whitespace-nowrap ${
          isGold
            ? 'text-[#F3D285] group-hover:text-amber-100'
            : 'text-[#EAE3D2] group-hover:text-amber-100'
        }`}
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: 'clamp(9px, 1.35cqw, 18px)',
        }}
      >
        {label}
      </span>
    </button>
  );
};

export const TitleScreen: React.FC<TitleScreenProps> = ({
  slotSummaries,
  mostRecentSlotId,
  onStartNewGame,
  onContinueSlot,
  onDeleteSlot,
}) => {
  const [activeModal, setActiveModal] = useState<
    'NONE' | 'NEW_GAME' | 'LOAD_GAME' | 'GUIDE' | 'SETTINGS'
  >('NONE');
  const [targetSlotId, setTargetSlotId] = useState<SaveSlotId>(() =>
    findFirstEmptySlot(slotSummaries)
  );
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const [confirmDeleteSlot, setConfirmDeleteSlot] = useState<SaveSlotId | null>(null);

  const [captainName, setCaptainName] = useState('Captain Vance');
  const [shipName, setShipName] = useState('');
  const [shipNameEdited, setShipNameEdited] = useState(false);
  const [seed, setSeed] = useState('MERIDIAN-7');
  const [size, setSize] = useState<GalaxySize>('Standard');
  const [difficulty, setDifficulty] = useState<Difficulty>('Tycoon');
  const [startingLicense, setStartingLicense] = useState<JobLicense | null>(null);

  const occupiedCount = SAVE_SLOT_IDS.filter((id) => Boolean(slotSummaries[id])).length;
  const recentSummary = mostRecentSlotId ? slotSummaries[mostRecentSlotId] : null;
  const isTargetOccupied = Boolean(slotSummaries[targetSlotId]);

  const selectedJob =
    JOB_LICENSES.find((l) => l.id === startingLicense) ?? null;
  const selectedShip = selectedJob
    ? SHIP_CLASSES.find((s) => s.id === selectedJob.startingShipId) ?? SHIP_CLASSES[0]
    : null;

  const handleSelectStartingJob = (licId: JobLicense) => {
    soundFX.playClick();
    setStartingLicense(licId);
    if (!shipNameEdited) {
      const job = JOB_LICENSES.find((l) => l.id === licId);
      const ship = job
        ? SHIP_CLASSES.find((s) => s.id === job.startingShipId)
        : undefined;
      if (ship) {
        setShipName(`MV ${ship.name.split(' ')[0]}`);
      }
    }
  };

  const handleRandomSeed = () => {
    soundFX.playClick();
    const pick = RANDOM_SEEDS[Math.floor(Math.random() * RANDOM_SEEDS.length)];
    const num = Math.floor(10 + Math.random() * 89);
    setSeed(`${pick.split('-')[0]}-${num}`);
  };

  const handleOpenNewCharter = (slotId?: SaveSlotId) => {
    soundFX.playClick();
    setTargetSlotId(slotId ?? findFirstEmptySlot(slotSummaries));
    setConfirmOverwrite(false);
    setActiveModal('NEW_GAME');
  };

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!startingLicense || !selectedJob) return;
    if (isTargetOccupied && !confirmOverwrite) {
      soundFX.playAlert();
      setConfirmOverwrite(true);
      return;
    }

    soundFX.playSuccess();
    setConfirmOverwrite(false);
    setActiveModal('NONE');
    onStartNewGame({
      targetSlotId,
      captainName,
      shipName,
      seed,
      size,
      difficulty,
      startingShipId: selectedJob.startingShipId,
      startingLicense,
    });
  };

  return (
    <div className="relative h-screen w-full bg-transparent text-zinc-100 flex flex-col justify-between overflow-hidden">
      {/* Main Title Stage */}
      <main className="flex-1 min-h-0 w-full flex flex-col items-center justify-center px-2 sm:px-4 py-3">
        <div
          className="relative mx-auto overflow-hidden"
          style={{
            width: 'min(100%, 1376px, calc((100vh - 4.5rem) * 1.7916))',
            aspectRatio: '1376 / 768',
            containerType: 'inline-size',
          }}
        >
          <img
            src={TITLE_ARTWORK_PATH}
            alt="Starbound Frontier Title Screen"
            className="block w-full h-full object-cover pointer-events-none select-none"
          />

          {/* Subtle perimeter blend into deep space starfield */}
          <div className="absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-[#0B0B0C] to-transparent pointer-events-none" />
          <div className="absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-[#0B0B0C] to-transparent pointer-events-none" />
          <div className="absolute inset-x-0 top-0 h-5 bg-gradient-to-b from-[#0B0B0C] to-transparent pointer-events-none" />
          <div className="absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-[#0B0B0C] to-transparent pointer-events-none" />

          {/* Button Stack aligned beneath STARBOUND FRONTIER logo on all screen sizes */}
          <div
            className="flex flex-col"
            style={{
              position: 'absolute',
              zIndex: 20,
              left: '57%',
              top: '48.5%',
              width: '30%',
              gap: 'clamp(2px, 0.65cqw, 10px)',
            }}
          >
            <MenuImageButton
              label="Continue Game"
              accent="gold"
              disabled={!mostRecentSlotId}
              onClick={() => {
                if (!mostRecentSlotId) return;
                soundFX.playSuccess();
                onContinueSlot(mostRecentSlotId);
              }}
            />

            <MenuImageButton
              label="New Game"
              onClick={() => handleOpenNewCharter()}
            />

            <MenuImageButton
              label="Load Game"
              onClick={() => {
                soundFX.playClick();
                setConfirmDeleteSlot(null);
                setActiveModal('LOAD_GAME');
              }}
            />

            <MenuImageButton
              label="Trader's Guide"
              onClick={() => {
                soundFX.playClick();
                setActiveModal('GUIDE');
              }}
            />

            <MenuImageButton
              label="Settings"
              onClick={() => {
                soundFX.playClick();
                setActiveModal('SETTINGS');
              }}
            />
          </div>
        </div>

        {/* Quiet Active Save Status Strip */}
        <div className="mt-3 text-[11px] font-mono tabular-nums text-zinc-400 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 px-4 text-center">
          <span>{occupiedCount} / 4 Save Slots</span>
          {recentSummary && mostRecentSlotId && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-zinc-200">
                Latest: {formatSlotLabel(mostRecentSlotId)} (
                {recentSummary.activeTitle ? `${recentSummary.activeTitle} · ` : ''}
                {recentSummary.captainName} · {recentSummary.shipName})
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatGameDateWithDay(recentSummary.day)}</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-400">
                {recentSummary.credits.toLocaleString()} cr
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {recentSummary.milestoneCount}/{recentSummary.totalMilestones} Milestones
              </span>
            </>
          )}
        </div>
      </main>

      {/* Subtle Footer */}
      <footer className="w-full max-w-[1376px] mx-auto px-6 py-2.5 flex flex-wrap items-center justify-between gap-4 text-[11px] text-zinc-500">
        <span>Auto-saves locally to your active slot after every jump and trade</span>
        <span>Use mouse drag &amp; scroll wheel on Galaxy Map</span>
      </footer>

      {/* LOAD GAME: 4-Slot Voyage Archive Modal */}
      {activeModal === 'LOAD_GAME' && (
        <div className="fixed inset-0 z-50 bg-[#0B0B0C]/80 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#171719] border border-[#26262A] rounded-xl overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-6 py-4 bg-[#171719] border-b border-[#26262A] flex items-center justify-between gap-4 shrink-0">
              <div>
                <h2
                  className="text-lg font-bold text-zinc-100"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Load Voyage · 4 Save Slots
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Continue any saved captain charter or launch a new voyage in an empty slot
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundFX.playClick();
                  setActiveModal('NONE');
                }}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-[#111113] transition-colors"
                aria-label="Close Load Game"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 p-6 overflow-y-auto space-y-3">
              {SAVE_SLOT_IDS.map((slotId) => {
                const summary = slotSummaries[slotId];
                const shipDef = summary
                  ? SHIP_CLASSES.find((s) => s.id === summary.shipClassId) ?? SHIP_CLASSES[0]
                  : null;
                const isMostRecent = slotId === mostRecentSlotId;
                const awaitingDelete = confirmDeleteSlot === slotId;

                if (!summary) {
                  return (
                    <div
                      key={slotId}
                      className="p-4 rounded-xl bg-[#0B0B0C] border border-[#26262A] flex items-center justify-between gap-4"
                    >
                      <div>
                        <div className="text-xs font-semibold text-zinc-400">
                          {formatSlotLabel(slotId)} · Empty Charter Slot
                        </div>
                        <div className="text-xs text-zinc-500 mt-0.5">
                          Ready for a fresh sector seed and starting vessel.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenNewCharter(slotId)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#111113] border border-[#26262A] text-zinc-200 hover:bg-[#171719] hover:border-amber-400/60 transition-colors whitespace-nowrap shrink-0"
                      >
                        <PlusCircle className="w-3.5 h-3.5 text-amber-400" />
                        <span>New Game Here</span>
                      </button>
                    </div>
                  );
                }

                return (
                  <div
                    key={slotId}
                    className={`p-4 rounded-xl border transition-colors ${
                      isMostRecent
                        ? 'bg-[#171719] border-amber-400/50'
                        : 'bg-[#0B0B0C] border-[#26262A]'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-14 h-14 rounded-lg bg-[#0B0B0C] border border-[#26262A] shrink-0 overflow-hidden flex items-center justify-center">
                          {shipDef && (
                            <img
                              src={shipDef.imagePath}
                              alt={summary.shipClassName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain"
                            />
                          )}
                        </div>

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            <span
                              className={`font-semibold ${
                                isMostRecent ? 'text-amber-400' : 'text-zinc-300'
                              }`}
                            >
                              {formatSlotLabel(slotId)}
                            </span>
                            <span className="text-zinc-600" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-zinc-400">{summary.difficulty}</span>
                            <span className="text-zinc-600" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono text-zinc-400">
                              Seed {summary.seed}
                            </span>
                          </div>

                          <div className="text-sm font-semibold text-zinc-100 truncate">
                            {summary.activeTitle && (
                              <span className="text-amber-400 mr-1.5 font-medium">
                                [{summary.activeTitle}]
                              </span>
                            )}
                            {summary.captainName} · {summary.shipName}{' '}
                            <span className="text-xs font-normal text-zinc-400">
                              ({summary.shipClassName})
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-mono tabular-nums text-zinc-400">
                            <span className="text-amber-400">
                              {summary.credits.toLocaleString()} cr
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{formatGameDateWithDay(summary.day)}</span>
                            <span aria-hidden="true">·</span>
                            <span>Docked: {summary.currentSystemName}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {summary.milestoneCount}/{summary.totalMilestones} Milestones
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        {awaitingDelete ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                soundFX.playClick();
                                onDeleteSlot(slotId);
                                setConfirmDeleteSlot(null);
                              }}
                              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-500 text-zinc-950 hover:bg-rose-400 transition-colors whitespace-nowrap shrink-0"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSlot(null)}
                              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#111113] text-zinc-300 hover:bg-[#171719] transition-colors whitespace-nowrap shrink-0"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                soundFX.playSuccess();
                                setActiveModal('NONE');
                                onContinueSlot(slotId);
                              }}
                              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                                isMostRecent
                                  ? 'bg-amber-400 text-zinc-950 hover:bg-amber-300'
                                  : 'bg-[#111113] text-zinc-100 hover:bg-[#171719]'
                              }`}
                            >
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>Load</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                soundFX.playClick();
                                setConfirmDeleteSlot(slotId);
                              }}
                              title={`Delete ${formatSlotLabel(slotId)}`}
                              className="p-2 rounded-lg bg-[#111113] border border-[#26262A] text-zinc-400 hover:text-rose-400 hover:border-rose-500/40 transition-colors shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="px-6 py-3 bg-[#171719] border-t border-[#26262A] flex items-center justify-between gap-4 shrink-0">
              <button
                type="button"
                onClick={() => handleOpenNewCharter()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-zinc-950 hover:bg-amber-300 transition-colors"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Start New Game</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFX.playClick();
                  setActiveModal('NONE');
                }}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#111113] text-zinc-100 hover:bg-[#171719] transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NEW GAME: Charter Configuration Modal */}
      {activeModal === 'NEW_GAME' && (
        <div className="fixed inset-0 z-50 bg-[#0B0B0C]/80 flex items-center justify-center p-4">
          <form
            onSubmit={handleStart}
            className="w-full max-w-xl bg-[#171719] border border-[#26262A] rounded-xl overflow-hidden flex flex-col max-h-[92vh]"
          >
            <div className="px-6 py-4 bg-[#171719] border-b border-[#26262A] flex items-center justify-between gap-3 shrink-0">
              <div>
                <h2
                  className="text-lg font-bold text-zinc-100"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  New Voyage Charter
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Configure save slot, sector seed, difficulty, and starting vessel
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-[#0B0B0C] border border-[#26262A] rounded-lg">
                  {SAVE_SLOT_IDS.map((slotId, idx) => {
                    const occupied = Boolean(slotSummaries[slotId]);
                    const selected = targetSlotId === slotId;
                    return (
                      <button
                        key={slotId}
                        type="button"
                        onClick={() => {
                          soundFX.playClick();
                          setTargetSlotId(slotId);
                          setConfirmOverwrite(false);
                        }}
                        className={`px-2 py-1 text-xs font-mono rounded transition-colors whitespace-nowrap ${
                          selected
                            ? 'bg-[#171719] text-amber-400 font-semibold'
                            : occupied
                            ? 'text-zinc-400 hover:text-zinc-200'
                            : 'text-zinc-500 hover:text-zinc-200'
                        }`}
                        title={
                          occupied
                            ? `Slot ${idx + 1} (${slotSummaries[slotId]?.captainName})`
                            : `Slot ${idx + 1} (Empty)`
                        }
                      >
                        S{idx + 1}
                        {occupied ? '•' : ''}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundFX.playClick();
                    setActiveModal('NONE');
                  }}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-[#111113] transition-colors"
                  aria-label="Close New Game"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 p-6 overflow-y-auto space-y-4">
              {isTargetOccupied && (
                <div className="p-3 rounded-lg bg-rose-950/25 border border-rose-500/40 flex items-center gap-2.5 text-xs text-rose-200">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>
                    {formatSlotLabel(targetSlotId)} currently holds{' '}
                    <span className="font-semibold">
                      {slotSummaries[targetSlotId]?.captainName}
                    </span>{' '}
                    ({slotSummaries[targetSlotId]?.shipName}). Launching in this slot will
                    overwrite it.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="captain-name"
                    className="block text-xs font-medium text-zinc-300 mb-1.5"
                  >
                    Captain Name
                  </label>
                  <input
                    id="captain-name"
                    type="text"
                    maxLength={24}
                    value={captainName}
                    onChange={(e) => setCaptainName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#111113] border border-[#26262A] rounded-lg text-zinc-100 focus:outline-none focus:border-amber-400"
                    placeholder="Captain Vance"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ship-name"
                    className="block text-xs font-medium text-zinc-300 mb-1.5"
                  >
                    Ship Name
                  </label>
                  <input
                    id="ship-name"
                    type="text"
                    maxLength={24}
                    value={shipName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setShipName(val);
                      setShipNameEdited(val.trim().length > 0);
                    }}
                    className="w-full px-3 py-2 text-sm bg-[#111113] border border-[#26262A] rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                    placeholder={
                      selectedShip
                        ? `MV ${selectedShip.name.split(' ')[0]}`
                        : 'MV Starbound'
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="galaxy-seed"
                    className="block text-xs font-medium text-zinc-300 mb-1.5"
                  >
                    Sector Seed
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="galaxy-seed"
                      type="text"
                      maxLength={20}
                      value={seed}
                      onChange={(e) => setSeed(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 text-sm font-mono bg-[#111113] border border-[#26262A] rounded-lg text-zinc-100 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={handleRandomSeed}
                      title="Randomize Seed"
                      className="px-3 py-2 bg-[#111113] border border-[#26262A] hover:border-[#34343A] rounded-lg text-zinc-300 hover:bg-[#171719] hover:text-zinc-100 transition-colors shrink-0"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Galaxy Scale
                  </span>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0B0C] border border-[#26262A] rounded-lg">
                    {(['Standard', 'Vast'] as GalaxySize[]).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          soundFX.playClick();
                          setSize(opt);
                        }}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          size === opt
                            ? 'bg-[#171719] text-zinc-100'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {opt} ({opt === 'Standard' ? '26' : '40'})
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Charter Difficulty
                </span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B0B0C] border border-[#26262A] rounded-lg">
                  {(['Frontier', 'Tycoon', 'Ironclad'] as Difficulty[]).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        soundFX.playClick();
                        setDifficulty(opt);
                      }}
                      className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        difficulty === opt
                          ? 'bg-[#171719] text-zinc-100'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-300">
                    Starting Job &amp; License (Required)
                  </span>
                  <span className="text-xs font-mono text-zinc-400 tabular-nums">
                    Start Capital:{' '}
                    {difficulty === 'Frontier'
                      ? '4,500 cr'
                      : difficulty === 'Tycoon'
                      ? '3,000 cr'
                      : '1,800 cr'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {JOB_LICENSES.map((lic) => {
                    const active = startingLicense === lic.id;
                    const ship = SHIP_CLASSES.find((s) => s.id === lic.startingShipId);
                    return (
                      <button
                        key={lic.id}
                        type="button"
                        onClick={() => handleSelectStartingJob(lic.id)}
                        className={`text-left p-3 rounded-lg border transition-colors ${
                          active
                            ? 'bg-[#171719] border-amber-400 text-zinc-100'
                            : 'bg-[#0B0B0C] border-[#26262A] text-zinc-400 hover:border-[#34343A]'
                        }`}
                      >
                        <div className="text-sm font-semibold text-zinc-100">
                          {lic.jobName}
                        </div>
                        <div className="text-[11px] text-amber-400 mt-0.5 font-medium">
                          {lic.licenseLabel}
                        </div>
                        <div className="text-[11px] text-zinc-500 mt-1">
                          {ship?.name}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-300">
                    Assigned Starting Vessel
                  </span>
                  {selectedJob && (
                    <span className="text-amber-400 font-medium">
                      {selectedJob.name}
                    </span>
                  )}
                </div>

                {selectedShip && selectedJob ? (
                  <div className="flex items-center gap-4 p-3 rounded-lg bg-[#0B0B0C] border border-[#26262A]/80">
                    <div className="w-16 h-16 rounded-lg bg-[#0B0B0C] border border-[#26262A] overflow-hidden shrink-0 flex items-center justify-center">
                      <img
                        src={selectedShip.imagePath}
                        alt={selectedShip.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-100">
                        {selectedShip.name} ·{' '}
                        <span className="font-mono text-zinc-300 tabular-nums">
                          {selectedShip.cargoCapacity}t Cargo ·{' '}
                          {selectedShip.passengerCapacity} Berths ·{' '}
                          {selectedShip.maxFuel} Fuel
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
                        {selectedShip.description}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-lg bg-[#0B0B0C] border border-[#26262A]/80 text-xs text-zinc-500">
                    Select a starting job above to assign your matching ship and license.
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-4 bg-[#171719] border-t border-[#26262A] flex items-center gap-2 shrink-0">
              {confirmOverwrite && isTargetOccupied ? (
                <>
                  <button
                    type="submit"
                    className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-zinc-950 bg-rose-400 rounded-lg hover:bg-rose-300 transition-colors"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>
                      Confirm Overwrite {formatSlotLabel(targetSlotId)} &amp; Launch
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmOverwrite(false)}
                    className="px-4 py-2.5 text-sm font-medium text-zinc-300 bg-[#111113] rounded-lg hover:bg-[#171719] transition-colors"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="submit"
                  disabled={!startingLicense}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-zinc-950 bg-amber-400 rounded-lg hover:bg-amber-300 disabled:bg-[#111113] disabled:text-zinc-500 disabled:cursor-not-allowed transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    {selectedJob
                      ? `Launch as ${selectedJob.jobName} (${formatSlotLabel(targetSlotId)})`
                      : 'Choose Starting Job to Launch'}
                  </span>
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {activeModal === 'GUIDE' && (
        <TradersGuideModal onClose={() => setActiveModal('NONE')} />
      )}

      {activeModal === 'SETTINGS' && (
        <SettingsModal onClose={() => setActiveModal('NONE')} />
      )}
    </div>
  );
};
