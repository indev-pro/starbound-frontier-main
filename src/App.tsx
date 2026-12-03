import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  COMMODITY_MAP,
  FACTIONS,
  JOB_LICENSES,
  MODULE_TRANSFER_FEE,
  SHIP_CLASSES,
  SHIP_UPGRADES,
} from './data/commodities';
import {
  advanceEconomyDays,
  canDockAtSystem,
  createPirateBlockadeEncounter,
  generateTravelEncounter,
  getJumpCost,
  getPassengersUsed,
  getShipStats,
  isBankAvailableAtSystem,
  RoutePlan,
  scanSystemsFromCurrent,
} from './engine/economyEngine';
import {
  buildCombatOutcomeSummary,
  createCombatSession,
  executeCombatTurn,
} from './engine/combatEngine';
import {
  applyReputationChange,
  getAdjustedBuyPrice,
  getAdjustedHullNetCost,
  getAdjustedLicenseFee,
  getAdjustedModuleCost,
  getAdjustedProcessingFee,
  getAdjustedSellPrice,
  getFactionPerks,
} from './engine/factionEngine';
import { computeMarketPrice, generateGalaxy, getEconomyProfile } from './engine/galaxyGenerator';
import {
  DEFAULT_CAREER_STATS,
  TOTAL_MILESTONES,
  applyMilestoneEvaluation,
} from './data/milestones';
import {
  ActiveTab,
  CombatActionType,
  CombatState,
  CombatSubsystem,
  Contract,
  Difficulty,
  EncounterOption,
  EncounterResultSummary,
  FactionId,
  GalaxySize,
  GalaxyState,
  GameScreen,
  JobLicense,
  LandingTab,
  ManufacturingRecipe,
  PlayerState,
  SaveSlotId,
  SaveSlotSummary,
  TravelAnimationState,
  TravelEncounter,
} from './types/game';
import {
  deleteSaveSlot,
  formatSlotLabel,
  getMostRecentSlotId,
  listSlotSummaries,
  loadSaveFromSlot,
  migrateLegacySaveIfNeeded,
  saveGameToSlot,
  setLastActiveSlotId,
} from './utils/saveSlots';
import { soundFX } from './utils/sound';
import { getGameSettings } from './utils/gameSettings';
import { TitleScreen } from './components/TitleScreen';
import { TopBar } from './components/TopBar';
import { GalaxyMapCanvas } from './components/GalaxyMapCanvas';
import { MarketPanel } from './components/MarketPanel';
import { EncounterModal } from './components/EncounterModal';
import { PlayerStatusBar } from './components/PlayerStatusBar';
import { PlayerInfoModal } from './components/PlayerInfoModal';
import { SystemLandingModal } from './components/SystemLandingModal';
import { TradersGuideModal } from './components/TradersGuideModal';
import { SaveSlotsModal } from './components/SaveSlotsModal';
import { StarfieldBackground } from './components/StarfieldBackground';
import { LoadingOverlay } from './components/LoadingOverlay';

function initSlotSummaries(): Record<SaveSlotId, SaveSlotSummary | null> {
  migrateLegacySaveIfNeeded();
  return listSlotSummaries();
}

export default function App() {
  const [screen, setScreen] = useState<GameScreen>('TITLE_MENU');
  const [activeTab, setActiveTab] = useState<ActiveTab>('GALAXY_MAP');
  const [slotSummaries, setSlotSummaries] = useState<
    Record<SaveSlotId, SaveSlotSummary | null>
  >(() => initSlotSummaries());
  const [activeSlotId, setActiveSlotId] = useState<SaveSlotId>(() => {
    const initial = initSlotSummaries();
    return getMostRecentSlotId(initial) ?? 'slot_1';
  });

  const [galaxy, setGalaxy] = useState<GalaxyState | null>(null);
  const [player, setPlayer] = useState<PlayerState | null>(null);
  const [selectedSystemId, setSelectedSystemId] = useState<string>('sys_0');
  const [showPlayerInfo, setShowPlayerInfo] = useState(false);
  const [showLanding, setShowLanding] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showSaveSlots, setShowSaveSlots] = useState(false);
  const [landingSubTab, setLandingSubTab] = useState<LandingTab>('OVERVIEW');

  const [travelAnim, setTravelAnim] = useState<TravelAnimationState | null>(null);
  const [pendingEncounter, setPendingEncounter] = useState<{
    encounter: TravelEncounter;
    remainingPath: string[];
    fromPort?: boolean;
    combat?: CombatState;
    result?: EncounterResultSummary;
  } | null>(null);
  const [notice, setNotice] = useState<{ text: string; tone: 'info' | 'good' | 'warn' } | null>(
    null
  );

  const [sessionKey, setSessionKey] = useState(0);
  const [loadingOverlay, setLoadingOverlay] = useState<{
    title: string;
    subtitle: string;
  } | null>(null);
  const transitionTimersRef = useRef<number[]>([]);
  const skipNextAutoSaveRef = useRef(false);

  const noticeTimeoutRef = useRef<number | null>(null);
  const showNotice = useCallback((text: string, tone: 'info' | 'good' | 'warn' = 'info') => {
    if (!getGameSettings().showToasts && tone !== 'warn') return;
    setNotice({ text, tone });
    if (noticeTimeoutRef.current) {
      window.clearTimeout(noticeTimeoutRef.current);
    }
    noticeTimeoutRef.current = window.setTimeout(() => {
      setNotice(null);
    }, 3600);
  }, []);

  useEffect(() => {
    return () => {
      transitionTimersRef.current.forEach((id) => window.clearTimeout(id));
      if (noticeTimeoutRef.current) {
        window.clearTimeout(noticeTimeoutRef.current);
      }
    };
  }, []);

  const runTransition = useCallback(
    (title: string, subtitle: string, work: () => void, durationMs = 460) => {
      transitionTimersRef.current.forEach((id) => window.clearTimeout(id));
      transitionTimersRef.current = [];
      setLoadingOverlay({ title, subtitle });

      const t1 = window.setTimeout(() => {
        work();
        const t2 = window.setTimeout(() => {
          setLoadingOverlay(null);
        }, durationMs);
        transitionTimersRef.current.push(t2);
      }, 60);
      transitionTimersRef.current.push(t1);
    },
    []
  );

  // Evaluate milestones & auto-save whenever player & galaxy update in active play
  useEffect(() => {
    if (screen !== 'PLAYING' || !player || !galaxy) return;

    const evaluated = applyMilestoneEvaluation(player, galaxy);
    if (evaluated.changed) {
      setPlayer(evaluated.player);
      setGalaxy(evaluated.galaxy);
      if (evaluated.newlyUnlocked.length > 0) {
        soundFX.playSuccess();
        const first = evaluated.newlyUnlocked[0];
        const extra =
          evaluated.newlyUnlocked.length > 1
            ? ` (+${evaluated.newlyUnlocked.length - 1} more)`
            : '';
        showNotice(
          `Milestone Unlocked: ${first.title} — Title "${first.captainTitle}"${extra}`,
          'good'
        );
      }
      return;
    }

    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }

    saveGameToSlot(activeSlotId, player, galaxy);
  }, [screen, player, galaxy, activeSlotId, showNotice]);

  const shipStats = useMemo(() => {
    if (!player) return null;
    return getShipStats(player.ship, player.activeContracts);
  }, [player]);

  const mostRecentSlotId = useMemo(
    () => getMostRecentSlotId(slotSummaries),
    [slotSummaries]
  );

  const handleStartNewGame = (config: {
    targetSlotId: SaveSlotId;
    captainName: string;
    shipName: string;
    seed: string;
    size: GalaxySize;
    difficulty: Difficulty;
    startingShipId: string;
    startingLicense: JobLicense;
  }) => {
    runTransition(
      'Charting New Sector',
      `${config.captainName || 'Captain'} · ${formatSlotLabel(config.targetSlotId)}`,
      () => {
        const { galaxy: newGalaxy, player: newPlayer } = generateGalaxy(
          config.seed,
          config.size,
          config.difficulty,
          config.captainName,
          config.startingShipId,
          config.startingLicense,
          config.shipName
        );
        const evaluated = applyMilestoneEvaluation(newPlayer, newGalaxy);
        skipNextAutoSaveRef.current = true;
        setActiveSlotId(config.targetSlotId);
        setGalaxy(evaluated.galaxy);
        setPlayer(evaluated.player);
        setSelectedSystemId(evaluated.player.currentSystemId);
        setActiveTab('GALAXY_MAP');
        setTravelAnim(null);
        setPendingEncounter(null);
        setShowPlayerInfo(false);
        setShowSaveSlots(false);
        setShowGuide(false);
        setLandingSubTab('OVERVIEW');
        setShowLanding(true);
        setSessionKey((k) => k + 1);
        setScreen('PLAYING');
        const saved = saveGameToSlot(
          config.targetSlotId,
          evaluated.player,
          evaluated.galaxy
        );
        if (saved.ok && saved.summary) {
          const summary = saved.summary;
          setSlotSummaries((prev) => ({
            ...prev,
            [config.targetSlotId]: summary,
          }));
        }
        const licDef = JOB_LICENSES.find((l) => l.id === config.startingLicense);
        showNotice(
          `Welcome aboard, ${evaluated.player.captainName} — ${
            licDef?.jobName ?? config.startingLicense
          } (${formatSlotLabel(config.targetSlotId)}).`,
          'info'
        );
      }
    );
  };

  const handleContinueSlot = (slotId: SaveSlotId) => {
    const loaded = loadSaveFromSlot(slotId);
    if (!loaded) return;
    runTransition(
      'Loading Voyage Data',
      `${formatSlotLabel(slotId)} · ${loaded.player.captainName}`,
      () => {
        skipNextAutoSaveRef.current = true;
        setActiveSlotId(slotId);
        setGalaxy(loaded.galaxy);
        setPlayer(loaded.player);
        setSelectedSystemId(loaded.player.currentSystemId);
        setActiveTab('GALAXY_MAP');
        setTravelAnim(null);
        setPendingEncounter(null);
        setShowPlayerInfo(false);
        setShowSaveSlots(false);
        setShowGuide(false);
        setLandingSubTab('OVERVIEW');
        setShowLanding(false);
        setNotice(null);
        setSessionKey((k) => k + 1);
        setScreen('PLAYING');
        setSlotSummaries(listSlotSummaries());
      }
    );
  };

  const handleExitToTitle = useCallback(
    (saveFirst: boolean) => {
      const currentPlayer = playerRef.current;
      const currentGalaxy = galaxyRef.current;
      runTransition(
        saveFirst ? 'Saving & Returning to Title' : 'Returning to Start Menu',
        saveFirst
          ? `Archiving ${formatSlotLabel(activeSlotId)} flight recorder`
          : 'Closing active sector telemetry',
        () => {
          if (noticeTimeoutRef.current) {
            window.clearTimeout(noticeTimeoutRef.current);
            noticeTimeoutRef.current = null;
          }
          setNotice(null);
          if (saveFirst && currentPlayer && currentGalaxy) {
            saveGameToSlot(activeSlotId, currentPlayer, currentGalaxy);
          }
          setTravelAnim(null);
          setPendingEncounter(null);
          setShowGuide(false);
          setShowSaveSlots(false);
          setShowPlayerInfo(false);
          setShowLanding(false);
          setLandingSubTab('OVERVIEW');
          setActiveTab('GALAXY_MAP');
          setSlotSummaries(listSlotSummaries());
          setScreen('TITLE_MENU');
        },
        380
      );
    },
    [activeSlotId, runTransition]
  );

  const handleDeleteSlot = (slotId: SaveSlotId) => {
    const updated = deleteSaveSlot(slotId);
    setSlotSummaries(updated);
    showNotice(`Deleted ${formatSlotLabel(slotId)}.`, 'info');
  };

  const handleQuickSave = () => {
    if (!player || !galaxy) return;
    const saved = saveGameToSlot(activeSlotId, player, galaxy);
    if (saved.ok && saved.summary) {
      setSlotSummaries((prev) => ({
        ...prev,
        [activeSlotId]: saved.summary,
      }));
      showNotice(`Game quick-saved to ${formatSlotLabel(activeSlotId)}.`, 'good');
    } else {
      showNotice('Failed to quick-save game.', 'warn');
    }
  };

  const handleSaveCopyToSlot = (targetSlotId: SaveSlotId) => {
    if (!player || !galaxy) return;
    const saved = saveGameToSlot(targetSlotId, player, galaxy);
    setLastActiveSlotId(activeSlotId);
    if (saved.ok && saved.summary) {
      const summary = saved.summary;
      setSlotSummaries((prev) => ({
        ...prev,
        [targetSlotId]: summary,
      }));
      showNotice(`Saved copy of voyage to ${formatSlotLabel(targetSlotId)}.`, 'good');
    } else if (saved.error) {
      showNotice(saved.error, 'warn');
    }
  };

  const completeHop = useCallback(
    (
      fromId: string,
      toId: string,
      remainingPath: string[],
      currentGalaxy: GalaxyState,
      currentPlayer: PlayerState
    ) => {
      const fromSys = currentGalaxy.systems[fromId];
      const toSys = currentGalaxy.systems[toId];
      const stats = getShipStats(currentPlayer.ship, currentPlayer.activeContracts);
      const jump = getJumpCost(fromSys, toSys, stats.jumpEfficiency);

      const visitedList = currentPlayer.visitedSystemIds ?? Object.keys(currentPlayer.intelCache);
      const wasVisitedBefore = visitedList.includes(toId);
      const nextVisitedList = wasVisitedBefore ? visitedList : [...visitedList, toId];

      const movedPlayer: PlayerState = {
        ...currentPlayer,
        currentSystemId: toId,
        visitedSystemIds: nextVisitedList,
        systemsVisited: nextVisitedList.length,
        transponderJumps: Math.max(0, (currentPlayer.transponderJumps ?? 0) - 1),
        ship: {
          ...currentPlayer.ship,
          fuel: Math.max(0, currentPlayer.ship.fuel - jump.fuelCost),
        },
      };

      const movedGalaxy: GalaxyState = {
        ...currentGalaxy,
        logs: [
          {
            id: `jump_${currentGalaxy.day}_${toId}_${Date.now()}`,
            day: currentGalaxy.day + jump.days,
            type: 'travel',
            message: `Jumped from ${fromSys.name} to ${toSys.name} (${jump.fuelCost} fuel, ${jump.days}d).`,
          },
          ...currentGalaxy.logs,
        ],
      };

      const advanced = advanceEconomyDays(movedGalaxy, movedPlayer, jump.days);
      setGalaxy(advanced.galaxy);
      setPlayer(advanced.player);

      // Check for procedural mid-transit encounter (including border transitions)
      const encounter = generateTravelEncounter(
        advanced.galaxy.systems[toId],
        advanced.player,
        advanced.galaxy.day,
        advanced.galaxy.difficulty,
        fromSys,
        advanced.galaxy.systems
      );

      if (encounter) {
        soundFX.playAlert();
        setTravelAnim(null);
        setPendingEncounter({
          encounter,
          remainingPath,
        });
        return;
      }

      if (remainingPath.length > 1) {
        setTravelAnim({
          path: remainingPath,
          currentHopIndex: 0,
          progress: 0,
          finalDestinationId: remainingPath[remainingPath.length - 1],
        });
      } else {
        setTravelAnim(null);
        setSelectedSystemId(toId);
        const dockCheck = canDockAtSystem(
          advanced.galaxy.systems[toId],
          advanced.player,
          advanced.galaxy.day
        );
        if (!dockCheck.allowed) {
          setLandingSubTab('OVERVIEW');
          setShowLanding(true);
          soundFX.playAlert();
          showNotice(`Docking clearance denied at ${toSys.name} — bribe or standing repair required.`, 'warn');
        } else {
          if (getGameSettings().autoOpenSpaceport) {
            setLandingSubTab('OVERVIEW');
            setShowLanding(true);
          }
          soundFX.playSuccess();
          showNotice(`Docked at ${toSys.name}.`, 'info');
        }
      }
    },
    [showNotice]
  );

  // Animate hyperlane hops smoothly
  const galaxyRef = useRef(galaxy);
  const playerRef = useRef(player);
  const travelAnimRef = useRef(travelAnim);
  galaxyRef.current = galaxy;
  playerRef.current = player;
  travelAnimRef.current = travelAnim;

  const travelHopKey = travelAnim
    ? `${travelAnim.path.join('>')}_${travelAnim.currentHopIndex}`
    : null;

  useEffect(() => {
    if (!travelHopKey) return;
    let frameId = 0;
    let lastTime = performance.now();
    let active = true;

    const step = (now: number) => {
      if (!active) return;
      const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const current = travelAnimRef.current;
      if (!current) return;

      const nextProgress = current.progress + dt * 2.1; // ~0.48s per hop
      if (nextProgress >= 1) {
        const fromId = current.path[current.currentHopIndex];
        const toId = current.path[current.currentHopIndex + 1];
        const rest = current.path.slice(current.currentHopIndex + 1);
        travelAnimRef.current = null;
        setTravelAnim(null);
        if (galaxyRef.current && playerRef.current) {
          completeHop(fromId, toId, rest, galaxyRef.current, playerRef.current);
        }
        return;
      }

      const nextState = { ...current, progress: nextProgress };
      travelAnimRef.current = nextState;
      setTravelAnim(nextState);
      frameId = requestAnimationFrame(step);
    };

    frameId = requestAnimationFrame(step);
    return () => {
      active = false;
      cancelAnimationFrame(frameId);
    };
  }, [travelHopKey, completeHop]);

  const handleJumpToSystem = (route: RoutePlan) => {
    if (!player || !galaxy || travelAnim || pendingEncounter) return;
    if (!route.reachable || route.path.length < 2) return;
    if (player.ship.fuel < route.totalFuel) {
      soundFX.playAlert();
      showNotice('Insufficient reactor fuel for this route.', 'warn');
      return;
    }
    setShowLanding(false);
    setShowPlayerInfo(false);
    soundFX.playJump();
    setTravelAnim({
      path: route.path,
      currentHopIndex: 0,
      progress: 0,
      finalDestinationId: route.path[route.path.length - 1],
    });
  };

  // Resolve Travel Encounter Choice
  const handleChooseEncounterOption = (option: EncounterOption) => {
    if (!pendingEncounter || !player || !galaxy) return;
    const { encounter, remainingPath } = pendingEncounter;
    const stats = getShipStats(player.ship, player.activeContracts);
    const hullBefore = player.ship.hull;
    const creditsBefore = player.credits;
    const fuelBefore = player.ship.fuel;

    const nextPlayer: PlayerState = {
      ...player,
      ship: {
        ...player.ship,
        cargo: { ...player.ship.cargo },
      },
      reputation: { ...player.reputation },
    };
    const nextGalaxy: GalaxyState = {
      ...galaxy,
      systems: { ...galaxy.systems },
      logs: [...galaxy.logs],
    };

    const sys = nextGalaxy.systems[encounter.systemId];
    const factionName = FACTIONS[sys.faction]?.name ?? sys.faction;
    let logMsg = '';
    let bannerMsg = '';
    let tone: 'info' | 'good' | 'warn' = 'info';

    let isCombat = false;
    let victory = true;
    let outcomeLabel = 'Encounter Cleared';
    let headline = encounter.title;
    let summary = '';
    let repDelta: { factionName: string; delta: number } | undefined;
    let cargoNote: string | undefined;
    let specialNote: string | undefined;

    switch (option.outcomeType) {
      case 'pay':
      case 'bribe': {
        const fee = option.costCredits ?? 0;
        nextPlayer.credits = Math.max(0, nextPlayer.credits - fee);
        if (encounter.id.startsWith('enc_hostile_patrol_')) {
          nextPlayer.clearedHostilePorts = {
            ...(nextPlayer.clearedHostilePorts ?? {}),
            [sys.id]: nextGalaxy.day + 5,
          };
          specialNote = `Harbor amnesty granted at ${sys.name} for 5 days.`;
        }
        if (fee === 0 && option.outcomeType === 'pay') {
          logMsg = `Invoked Belt Syndicate truce near ${sys.name}; corsairs stood down.`;
          bannerMsg = 'Syndicate truce honored — safe passage!';
          tone = 'good';
          outcomeLabel = 'Syndicate Truce Honored';
          headline = 'Corsair Truce Cleared';
          summary = `Belt raiders recognized your Syndicate standing near ${sys.name} and cleared the corridor with zero tribute.`;
          soundFX.playSuccess();
        } else {
          logMsg = `Paid ${fee.toLocaleString()} cr during ${encounter.title} near ${sys.name}.`;
          bannerMsg = `Cleared encounter (-${fee.toLocaleString()} cr).`;
          outcomeLabel = option.outcomeType === 'bribe' ? 'Transit Expedited' : 'Tribute Paid';
          headline = `Cleared ${encounter.title}`;
          summary = `Transferred ${fee.toLocaleString()} cr to resolve the contact peacefully with zero hull damage.`;
          soundFX.playTrade();
        }
        break;
      }
      case 'comply': {
        const stims = nextPlayer.ship.cargo['neural_stims']?.quantity ?? 0;
        const hasTransponder = (nextPlayer.transponderJumps ?? 0) > 0;
        if (stims > 0 && hasTransponder) {
          logMsg = `Forged Directorate transponder masked ${stims}t Restricted Stims during customs inspection at ${sys.name}.`;
          bannerMsg = 'Forged transponder masked contraband scan!';
          tone = 'good';
          outcomeLabel = 'Transponder Spoofed Scan';
          headline = 'Manifest Cleared via Spoofed ID';
          summary = `Your forged Directorate transponder broadcast false cargo telemetry near ${sys.name}, passing inspection without alerting customs.`;
          specialNote = `Forged transponder active (${nextPlayer.transponderJumps} jump${
            (nextPlayer.transponderJumps ?? 0) === 1 ? '' : 's'
          } remaining).`;
          soundFX.playSuccess();
        } else if (stims > 0) {
          delete nextPlayer.ship.cargo['neural_stims'];
          const fine = Math.min(nextPlayer.credits, stims * 220 + 300);
          nextPlayer.credits -= fine;
          const repRes = applyReputationChange(nextPlayer.reputation, sys.faction, -8);
          nextPlayer.reputation = repRes.nextReputation;
          logMsg = `Customs seized ${stims}t Restricted Stims and fined ${fine} cr.`;
          bannerMsg = `Contraband seized! Fined ${fine.toLocaleString()} cr.`;
          tone = 'warn';
          victory = false;
          outcomeLabel = 'Contraband Seized';
          headline = 'Directorate Inspection Violation';
          summary = `Customs patrol confiscated restricted cargo and assessed a ${fine.toLocaleString()} cr penalty.`;
          repDelta = { factionName, delta: -8 };
          cargoNote = `Confiscated ${stims}t Restricted Stims from cargo hold.`;
          soundFX.playAlert();
        } else {
          logMsg = `Passed Directorate customs inspection at ${sys.name} without incident.`;
          bannerMsg = 'Manifest cleared by customs.';
          tone = 'good';
          outcomeLabel = 'Manifest Cleared';
          headline = 'Inspection Passed';
          summary = `Directorate customs verified your manifest near ${sys.name} with zero discrepancies.`;
          soundFX.playSuccess();
        }
        break;
      }
      case 'jettison': {
        const stims = nextPlayer.ship.cargo['neural_stims']?.quantity ?? 0;
        if (stims > 0) {
          delete nextPlayer.ship.cargo['neural_stims'];
          logMsg = `Jettisoned ${stims}t Restricted Stims into deep space to evade customs confiscation near ${sys.name}.`;
          bannerMsg = 'Contraband jettisoned. Search evaded.';
          tone = 'info';
          outcomeLabel = 'Contraband Jettisoned';
          headline = 'Inspection Clean';
          summary = `Dumped illegal cargo prior to scan lock, avoiding fines and faction penalties.`;
          cargoNote = `Jettisoned ${stims}t Restricted Stims into deep space.`;
          soundFX.playClick();
        } else {
          logMsg = `No contraband found to jettison near ${sys.name}.`;
          bannerMsg = 'Manifest clean.';
          tone = 'info';
          outcomeLabel = 'Manifest Clean';
          headline = 'No Contraband Aboard';
          summary = `Cargo hold verified clear of restricted goods near ${sys.name}.`;
          soundFX.playClick();
        }
        break;
      }
      case 'flee': {
        isCombat = encounter.kind === 'pirate' || Boolean(encounter.isBlockade);
        const escapeChance = Math.min(0.88, 0.35 + stats.enginePower * 0.06);
        if (Math.random() <= escapeChance) {
          logMsg = `Outran interceptors near ${sys.name} with zero hull damage.`;
          bannerMsg = 'Evasive burn succeeded!';
          tone = 'good';
          victory = true;
          outcomeLabel = 'Evaded Pursuit';
          headline = 'Clean Break Achieved';
          summary = `${nextPlayer.ship.customName}'s engines (Power ${stats.enginePower}) outpaced pursuing interceptors near ${sys.name}.`;
          soundFX.playSuccess();
        } else {
          const dmg = Math.max(12, Math.round(28 - stats.firepower * 1.2));
          nextPlayer.ship.hull = Math.max(0, nextPlayer.ship.hull - dmg);
          logMsg = `Took ${dmg} hull damage while breaking away near ${sys.name}.`;
          bannerMsg = `Hull hit during escape (-${dmg} Hull).`;
          tone = 'warn';
          victory = false;
          outcomeLabel = nextPlayer.ship.hull <= 0 ? 'Vessel Destroyed' : 'Escaped Under Fire';
          headline =
            nextPlayer.ship.hull <= 0
              ? 'Catastrophic Hull Breach During Escape'
              : 'Pursuit Break Took Weapons Fire';
          summary =
            nextPlayer.ship.hull <= 0
              ? `Enemy salvo overwhelmed your aft plating as ${nextPlayer.ship.customName} attempted to break lock.`
              : `Took ${dmg} hull damage from parting salvoes before clearing weapons range near ${sys.name}.`;
          soundFX.playAlert();
        }
        break;
      }
      case 'fight': {
        const combatSession = createCombatSession(
          encounter,
          sys,
          player,
          galaxy.difficulty
        );
        soundFX.playAlert();
        setPendingEncounter({
          ...pendingEncounter,
          combat: combatSession,
        });
        return;
      }
      case 'salvage': {
        const localPerks = getFactionPerks(sys.faction, nextPlayer.reputation[sys.faction] ?? 0);
        const salvMult = localPerks.salvageBonusMultiplier;
        const crFound = Math.round((280 + Math.floor(Math.random() * 440)) * salvMult);
        const fuelFound = Math.round((12 + Math.floor(Math.random() * 14)) * salvMult);
        nextPlayer.credits += crFound;
        nextPlayer.ship.fuel = Math.min(
          stats.maxFuel,
          nextPlayer.ship.fuel + fuelFound
        );
        const hitDebris = Math.random() < 0.28;
        if (hitDebris) {
          nextPlayer.ship.hull = Math.max(1, nextPlayer.ship.hull - 8);
          bannerMsg = `Salvaged ${crFound} cr & ${fuelFound} fuel (-8 Hull from debris).`;
          summary = `Recovered usable credits and refined reactor fuel from the hulk, though shifting wreckage clipped your hull.`;
        } else {
          bannerMsg = `Salvaged ${crFound} cr and ${fuelFound} fuel cells.`;
          summary =
            salvMult > 1
              ? `Freeport Salvage Charter boosted haul (+${Math.round((salvMult - 1) * 100)}% recovery) from the derelict freighter.`
              : `Drone teams extracted intact credit chits and fuel canisters cleanly from the derelict freighter.`;
        }
        logMsg = `Salvaged drifting freighter near ${sys.name} (+${crFound} cr, +${fuelFound} fuel).`;
        tone = 'good';
        outcomeLabel = 'Salvage Recovered';
        headline = `Derelict Freighter Stripped`;
        soundFX.playSuccess();
        break;
      }
      case 'aid': {
        const reward = 360 + Math.floor(Math.random() * 240);
        nextPlayer.ship.fuel = Math.max(0, nextPlayer.ship.fuel - 10);
        nextPlayer.credits += reward;
        const repRes = applyReputationChange(nextPlayer.reputation, sys.faction, 5);
        nextPlayer.reputation = repRes.nextReputation;
        logMsg = `Aided distressed skiff near ${sys.name} (+${reward} cr, +5 ${sys.faction} rep).`;
        bannerMsg = `Skiff stabilized! +${reward} cr & faction standing.`;
        tone = 'good';
        outcomeLabel = 'Distress Assist Complete';
        headline = `Mining Skiff Stabilized`;
        summary = `Transferred 10 units of emergency fuel to restart their reactor. The crew wired a gratitude stipend and logged a commendation.`;
        repDelta = { factionName, delta: 5 };
        soundFX.playSuccess();
        break;
      }
      case 'ignore':
      default:
        logMsg = `Continued past sector contact near ${sys.name}.`;
        bannerMsg = `Arrived at ${sys.name}.`;
        soundFX.playClick();
        break;
    }

    nextGalaxy.logs.unshift({
      id: `enc_res_${Date.now()}`,
      day: nextGalaxy.day,
      type: 'combat',
      message: logMsg,
    });

    setPlayer(nextPlayer);
    setGalaxy(nextGalaxy);
    showNotice(bannerMsg, tone);

    // If simply maintaining course / ignoring a passive contact, resume immediately
    if (option.outcomeType === 'ignore') {
      setPendingEncounter(null);
      if (remainingPath.length > 1) {
        setTravelAnim({
          path: remainingPath,
          currentHopIndex: 0,
          progress: 0,
          finalDestinationId: remainingPath[remainingPath.length - 1],
        });
      } else {
        setSelectedSystemId(nextPlayer.currentSystemId);
        if (getGameSettings().autoOpenSpaceport) {
          setLandingSubTab('OVERVIEW');
          setShowLanding(true);
        }
      }
      return;
    }

    const resultSummary: EncounterResultSummary = {
      isCombat,
      victory,
      outcomeLabel,
      headline,
      summary,
      systemName: sys.name,
      shipName: nextPlayer.ship.customName,
      shipClassName: stats.shipClassName,
      hullBefore,
      hullAfter: nextPlayer.ship.hull,
      maxHull: stats.maxHull,
      creditsDelta: nextPlayer.credits - creditsBefore,
      creditsAfter: nextPlayer.credits,
      fuelDelta: nextPlayer.ship.fuel - fuelBefore,
      repDelta,
      cargoNote,
      specialNote,
      tone,
    };

    setPendingEncounter({
      ...pendingEncounter,
      result: resultSummary,
    });
  };

  const handleCombatAction = (
    action: CombatActionType,
    targetSubsystem?: CombatSubsystem
  ) => {
    if (!pendingEncounter?.combat || !player || !galaxy) return;
    const currentCombat = pendingEncounter.combat;
    const nextCombat = executeCombatTurn(currentCombat, action, targetSubsystem);

    if (nextCombat.status === 'ongoing') {
      soundFX.playClick();
      setPendingEncounter({
        ...pendingEncounter,
        combat: nextCombat,
      });
      return;
    }

    const sys = galaxy.systems[nextCombat.systemId];
    const factionName = FACTIONS[sys.faction]?.name ?? sys.faction;
    const creditsBefore = player.credits;
    const hullDelta = Math.max(0, currentCombat.hullBefore - nextCombat.player.hull);

    const nextPlayer: PlayerState = {
      ...player,
      ship: {
        ...player.ship,
        hull: nextCombat.player.hull,
      },
      reputation: { ...player.reputation },
    };
    const nextGalaxy: GalaxyState = {
      ...galaxy,
      systems: { ...galaxy.systems },
      logs: [...galaxy.logs],
    };

    let repDelta: { factionName: string; delta: number } | undefined;
    let specialNote: string | undefined;
    let logMsg = '';
    let bannerMsg = '';
    let tone: 'info' | 'good' | 'warn' = 'info';

    if (nextCombat.status === 'victory') {
      nextPlayer.credits += nextCombat.bountyCredits;
      const prevCareer = nextPlayer.careerStats ?? DEFAULT_CAREER_STATS;
      nextPlayer.careerStats = {
        ...prevCareer,
        piratesDefeated: prevCareer.piratesDefeated + 1,
        blockadesBroken: nextCombat.isBlockade
          ? prevCareer.blockadesBroken + 1
          : prevCareer.blockadesBroken,
      };
      tone = 'good';

      if (nextCombat.isBlockade) {
        nextGalaxy.systems[sys.id] = {
          ...sys,
          activeEvent: null,
        };
        const repRes = applyReputationChange(nextPlayer.reputation, sys.faction, 4);
        nextPlayer.reputation = repRes.nextReputation;
        repDelta = { factionName, delta: 4 };
        specialNote = `Pirate Blockade lifted — ${sys.name} Commodity Exchange and Fabrication Bays are now reopened.`;
        logMsg = `Defeated Pirate Blockade at ${sys.name} in ${nextCombat.turn} turns (+${nextCombat.bountyCredits.toLocaleString()} cr, -${hullDelta} Hull).`;
        bannerMsg = `Blockade broken! +${nextCombat.bountyCredits.toLocaleString()} cr bounty.`;
      } else if (nextCombat.enemyKind === 'patrol') {
        const repRes = applyReputationChange(nextPlayer.reputation, sys.faction, -6);
        nextPlayer.reputation = repRes.nextReputation;
        repDelta = { factionName, delta: -6 };
        logMsg = `Repelled ${factionName} patrol near ${sys.name} (+${nextCombat.bountyCredits.toLocaleString()} cr salvage, -${hullDelta} Hull).`;
        bannerMsg = `Patrol repelled (+${nextCombat.bountyCredits.toLocaleString()} cr salvage).`;
      } else {
        if (sys.activeEvent?.type === 'Border Skirmish') {
          const repRes = applyReputationChange(nextPlayer.reputation, sys.faction, 2, false);
          nextPlayer.reputation = repRes.nextReputation;
          repDelta = { factionName, delta: 2 };
        }
        logMsg = `Neutralized ${nextCombat.enemy.name} near ${sys.name} (+${nextCombat.bountyCredits.toLocaleString()} cr bounty, -${hullDelta} Hull).`;
        bannerMsg = `Raider neutralized! +${nextCombat.bountyCredits.toLocaleString()} cr bounty.`;
      }
      soundFX.playSuccess();
    } else if (nextCombat.status === 'disengaged') {
      tone = 'info';
      logMsg = `Disengaged from ${nextCombat.enemy.name} near ${sys.name} (-${hullDelta} Hull).`;
      bannerMsg = `Disengaged from combat (-${hullDelta} Hull).`;
      soundFX.playClick();
    } else {
      tone = 'warn';
      logMsg = `${nextPlayer.ship.customName} was destroyed by ${nextCombat.enemy.name} near ${sys.name}.`;
      bannerMsg = 'Critical hull breach — vessel lost!';
      soundFX.playAlert();
    }

    nextGalaxy.logs.unshift({
      id: `cmb_res_${Date.now()}`,
      day: nextGalaxy.day,
      type: 'combat',
      message: logMsg,
    });

    const summary = buildCombatOutcomeSummary(
      nextCombat,
      sys,
      creditsBefore,
      nextPlayer.credits,
      repDelta,
      specialNote
    );

    setPlayer(nextPlayer);
    setGalaxy(nextGalaxy);
    showNotice(bannerMsg, tone);
    setPendingEncounter({
      ...pendingEncounter,
      combat: undefined,
      result: summary,
    });
  };

  const handleContinueAfterEncounter = () => {
    if (!pendingEncounter || !player || !galaxy) return;
    const { remainingPath, fromPort } = pendingEncounter;
    setPendingEncounter(null);

    if (player.ship.hull <= 0) {
      setScreen('GAME_OVER');
      return;
    }

    if (remainingPath.length > 1) {
      setTravelAnim({
        path: remainingPath,
        currentHopIndex: 0,
        progress: 0,
        finalDestinationId: remainingPath[remainingPath.length - 1],
      });
    } else {
      setSelectedSystemId(player.currentSystemId);
      const currSys = galaxy.systems[player.currentSystemId];
      const dockCheck = currSys ? canDockAtSystem(currSys, player, galaxy.day) : { allowed: true };
      if (!dockCheck.allowed || fromPort || getGameSettings().autoOpenSpaceport) {
        setLandingSubTab('OVERVIEW');
        setShowLanding(true);
      }
    }
  };

  const handleChallengeBlockade = () => {
    if (!player || !galaxy || travelAnim || pendingEncounter) return;
    const sys = galaxy.systems[player.currentSystemId];
    if (!sys || sys.activeEvent?.type !== 'Pirate Blockade') return;
    soundFX.playAlert();
    setShowLanding(false);
    setPendingEncounter({
      encounter: createPirateBlockadeEncounter(sys, player, galaxy.day),
      remainingPath: [],
      fromPort: true,
    });
  };

  // Market Buy Commodity
  const handleBuyCommodity = (commodityId: string, quantity: number) => {
    if (!player || !galaxy || !shipStats || quantity <= 0) return;
    const sys = galaxy.systems[player.currentSystemId];
    const def = COMMODITY_MAP[commodityId];
    if (!def) return;
    if (def.legal && sys.activeEvent?.type === 'Pirate Blockade') {
      soundFX.playAlert();
      showNotice('Market is shut down due to an active Pirate Blockade.', 'warn');
      return;
    }
    const entry = sys.market[commodityId];
    const localPerks = getFactionPerks(sys.faction, player.reputation[sys.faction] ?? 0);
    const unitPrice = def.legal && entry
      ? getAdjustedBuyPrice(entry.price, localPerks)
      : def.basePrice;
    const availableStock = entry ? entry.stock : 99;
    const freeSpace = shipStats.cargoCapacity - shipStats.cargoUsed;
    const qty = Math.min(
      quantity,
      availableStock,
      freeSpace,
      Math.floor(player.credits / unitPrice)
    );
    if (qty <= 0) return;

    const totalCost = qty * unitPrice;
    const prevHold = player.ship.cargo[commodityId];
    const newQty = (prevHold?.quantity ?? 0) + qty;
    const newAvgCost =
      ((prevHold?.quantity ?? 0) * (prevHold?.avgCost ?? 0) + totalCost) / newQty;

    let updatedSys = sys;
    let nextCacheEntry = player.intelCache[sys.id];

    if (entry) {
      // Dynamic price impact: buying depletes stock & nudges local base price upward
      const nextStock = entry.stock - qty;
      const impactBoost = (qty / Math.max(25, entry.targetStock)) * 0.25;
      const nextImpact = Math.min(0.45, entry.playerPriceImpact + impactBoost);
      const profile = getEconomyProfile(sys.economy, sys.techLevel, def.category, def.id);
      const evtMult =
        sys.activeEvent && sys.activeEvent.affectedClasses.includes(def.category)
          ? sys.activeEvent.priceMultiplier
          : 1;
      const nextPrice = computeMarketPrice(
        def.basePrice,
        nextStock,
        entry.targetStock,
        profile.priceBias,
        nextImpact,
        evtMult
      );

      const updatedHistory = [...entry.priceHistory];
      if (updatedHistory.length > 0) {
        updatedHistory[updatedHistory.length - 1] = nextPrice;
      }

      updatedSys = {
        ...sys,
        market: {
          ...sys.market,
          [commodityId]: {
            ...entry,
            stock: nextStock,
            previousPrice: entry.price,
            price: nextPrice,
            priceHistory: updatedHistory,
            playerPriceImpact: nextImpact,
          },
        },
      };

      nextCacheEntry = {
        ...player.intelCache[sys.id],
        systemId: sys.id,
        day: galaxy.day,
        prices: {
          ...(player.intelCache[sys.id]?.prices ?? {}),
          [commodityId]: nextPrice,
        },
        stocks: {
          ...(player.intelCache[sys.id]?.stocks ?? {}),
          [commodityId]: nextStock,
        },
      };
    }

    const nextPlayer: PlayerState = {
      ...player,
      credits: player.credits - totalCost,
      tradesCompleted: player.tradesCompleted + 1,
      ship: {
        ...player.ship,
        cargo: {
          ...player.ship.cargo,
          [commodityId]: {
            commodityId,
            quantity: newQty,
            avgCost: newAvgCost,
          },
        },
      },
      intelCache: {
        ...player.intelCache,
        ...(nextCacheEntry ? { [sys.id]: nextCacheEntry } : {}),
      },
    };

    setGalaxy({
      ...galaxy,
      systems: { ...galaxy.systems, [sys.id]: updatedSys },
    });
    setPlayer(nextPlayer);
    soundFX.playTrade();
    showNotice(`Bought ${qty}t ${def.name} for ${totalCost.toLocaleString()} cr.`, 'info');
  };

  // Market Sell Commodity
  const handleSellCommodity = (commodityId: string, quantity: number) => {
    if (!player || !galaxy || quantity <= 0) return;
    const hold = player.ship.cargo[commodityId];
    if (!hold || hold.quantity <= 0) return;

    const sys = galaxy.systems[player.currentSystemId];
    const def = COMMODITY_MAP[commodityId];
    if (!def) return;
    if (def.legal && sys.activeEvent?.type === 'Pirate Blockade') {
      soundFX.playAlert();
      showNotice('Market is shut down due to an active Pirate Blockade.', 'warn');
      return;
    }
    const entry = sys.market[commodityId];
    const localPerks = getFactionPerks(sys.faction, player.reputation[sys.faction] ?? 0);
    const unitPrice = def.legal && entry
      ? getAdjustedSellPrice(entry.price, localPerks)
      : Math.round(def.basePrice * 1.35);
    const qty = Math.min(quantity, hold.quantity);
    const revenue = qty * unitPrice;
    const profit = Math.round(revenue - qty * hold.avgCost);

    const remainingQty = hold.quantity - qty;
    const nextCargo = { ...player.ship.cargo };
    if (remainingQty <= 0) {
      delete nextCargo[commodityId];
    } else {
      nextCargo[commodityId] = { ...hold, quantity: remainingQty };
    }

    let updatedSys = sys;
    let nextCacheEntry = player.intelCache[sys.id];

    if (entry) {
      const nextStock = entry.stock + qty;
      const impactDrop = (qty / Math.max(25, entry.targetStock)) * 0.25;
      const nextImpact = Math.max(-0.38, entry.playerPriceImpact - impactDrop);
      const profile = getEconomyProfile(sys.economy, sys.techLevel, def.category, def.id);
      const evtMult =
        sys.activeEvent && sys.activeEvent.affectedClasses.includes(def.category)
          ? sys.activeEvent.priceMultiplier
          : 1;
      const nextPrice = computeMarketPrice(
        def.basePrice,
        nextStock,
        entry.targetStock,
        profile.priceBias,
        nextImpact,
        evtMult
      );

      const updatedHistory = [...entry.priceHistory];
      if (updatedHistory.length > 0) {
        updatedHistory[updatedHistory.length - 1] = nextPrice;
      }

      updatedSys = {
        ...sys,
        market: {
          ...sys.market,
          [commodityId]: {
            ...entry,
            stock: nextStock,
            previousPrice: entry.price,
            price: nextPrice,
            priceHistory: updatedHistory,
            playerPriceImpact: nextImpact,
          },
        },
      };

      nextCacheEntry = {
        ...player.intelCache[sys.id],
        systemId: sys.id,
        day: galaxy.day,
        prices: {
          ...(player.intelCache[sys.id]?.prices ?? {}),
          [commodityId]: nextPrice,
        },
        stocks: {
          ...(player.intelCache[sys.id]?.stocks ?? {}),
          [commodityId]: nextStock,
        },
      };
    }

    const nextPlayer: PlayerState = {
      ...player,
      credits: player.credits + revenue,
      netProfit: player.netProfit + profit,
      tradesCompleted: player.tradesCompleted + 1,
      ship: {
        ...player.ship,
        cargo: nextCargo,
      },
      intelCache: {
        ...player.intelCache,
        ...(nextCacheEntry ? { [sys.id]: nextCacheEntry } : {}),
      },
    };

    setGalaxy({
      ...galaxy,
      systems: { ...galaxy.systems, [sys.id]: updatedSys },
    });
    setPlayer(nextPlayer);
    soundFX.playTrade();
    showNotice(
      `Sold ${qty}t ${def.name} for ${revenue.toLocaleString()} cr (${
        profit >= 0 ? `+${profit.toLocaleString()}` : profit.toLocaleString()
      } cr net).`,
      profit >= 0 ? 'good' : 'info'
    );
  };

  // Station Manufacturing Handler
  const handleManufacture = (recipe: ManufacturingRecipe, batches: number) => {
    if (!player || !galaxy || !shipStats || batches <= 0) return;
    const sys = galaxy.systems[player.currentSystemId];
    if (sys?.activeEvent?.type === 'Pirate Blockade') {
      soundFX.playAlert();
      showNotice('Fabrication bays are closed during a Pirate Blockade.', 'warn');
      return;
    }
    const localPerks = getFactionPerks(sys.faction, player.reputation[sys.faction] ?? 0);
    const unitFee = getAdjustedProcessingFee(recipe.processingFee, localPerks);
    const totalFee = unitFee * batches;
    if (player.credits < totalFee) return;

    const nextCargo = { ...player.ship.cargo };
    let totalInputCost = totalFee;

    for (const inp of recipe.inputs) {
      const needed = inp.quantity * batches;
      const hold = nextCargo[inp.commodityId];
      if (!hold || hold.quantity < needed) return;
      totalInputCost += hold.avgCost * needed;
      const rem = hold.quantity - needed;
      if (rem <= 0) {
        delete nextCargo[inp.commodityId];
      } else {
        nextCargo[inp.commodityId] = { ...hold, quantity: rem };
      }
    }

    const outQty = recipe.outputQuantity * batches;
    const prevOut = nextCargo[recipe.outputId];
    const combinedQty = (prevOut?.quantity ?? 0) + outQty;
    const combinedAvgCost =
      ((prevOut?.quantity ?? 0) * (prevOut?.avgCost ?? 0) + totalInputCost) /
      combinedQty;

    nextCargo[recipe.outputId] = {
      commodityId: recipe.outputId,
      quantity: combinedQty,
      avgCost: combinedAvgCost,
    };

    const prevCareer = player.careerStats ?? DEFAULT_CAREER_STATS;
    setPlayer({
      ...player,
      credits: player.credits - totalFee,
      careerStats: {
        ...prevCareer,
        itemsManufactured: prevCareer.itemsManufactured + batches,
      },
      ship: {
        ...player.ship,
        cargo: nextCargo,
      },
    });
    soundFX.playSuccess();
    showNotice(
      `Manufactured ${outQty}t ${recipe.outputName} (${totalFee.toLocaleString()} cr fee).`,
      'good'
    );
  };

  // Shipyard Handlers
  const handleRefuel = (amount: number, cost: number) => {
    if (!player || !shipStats || amount <= 0 || player.credits < cost) return;
    setPlayer({
      ...player,
      credits: player.credits - cost,
      ship: {
        ...player.ship,
        fuel: Math.min(shipStats.maxFuel, player.ship.fuel + amount),
      },
    });
    showNotice(`Refueled +${amount} units.`, 'info');
  };

  const handleRepair = (amount: number, cost: number) => {
    if (!player || !shipStats || amount <= 0 || player.credits < cost) return;
    setPlayer({
      ...player,
      credits: player.credits - cost,
      ship: {
        ...player.ship,
        hull: Math.min(shipStats.maxHull, player.ship.hull + amount),
      },
    });
    showNotice(`Repaired +${amount} Hull integrity.`, 'good');
  };

  const handleBuyUpgrade = (upgradeId: string) => {
    if (!player || !galaxy || !shipStats) return;
    const upg = SHIP_UPGRADES.find((u) => u.id === upgradeId);
    if (!upg) return;
    const sys = galaxy.systems[player.currentSystemId];
    const localPerks = getFactionPerks(sys.faction, player.reputation[sys.faction] ?? 0);
    const effectiveCost = getAdjustedModuleCost(upg.cost, localPerks);
    if (
      player.ship.upgrades.includes(upgradeId) ||
      player.ship.upgrades.length >= shipStats.upgradeSlots ||
      player.credits < effectiveCost
    ) {
      return;
    }

    const nextShip = {
      ...player.ship,
      upgrades: [...player.ship.upgrades, upgradeId],
      hull: player.ship.hull + (upg.hullBonus ?? 0),
    };

    const updatedPlayer: PlayerState = {
      ...player,
      credits: player.credits - effectiveCost,
      ship: nextShip,
    };

    if (upg.scannerRange || upg.unlocksTradeLedger) {
      const scanned = scanSystemsFromCurrent(galaxy, updatedPlayer);
      setGalaxy(scanned.galaxy);
      setPlayer(scanned.player);
    } else {
      setPlayer(updatedPlayer);
    }
    soundFX.playSuccess();
    showNotice(`Installed ${upg.name}.`, 'good');
  };

  const handleBuyShip = (
    shipClassId: string,
    transferUpgradeIds: string[] = [],
    customName?: string
  ) => {
    if (!player || !galaxy || !shipStats) return;
    const nextCls = SHIP_CLASSES.find((s) => s.id === shipClassId);
    const currCls = SHIP_CLASSES.find((s) => s.id === player.ship.classId);
    if (!nextCls || !currCls || nextCls.id === currCls.id) return;

    const validTransfers = Array.from(new Set(transferUpgradeIds)).filter((id) =>
      player.ship.upgrades.includes(id)
    );
    if (validTransfers.length > nextCls.upgradeSlots) return;

    const sys = galaxy.systems[player.currentSystemId];
    const localPerks = getFactionPerks(sys.faction, player.reputation[sys.faction] ?? 0);
    const tradeIn = Math.round(currCls.baseCost * 0.65);
    const netCost = getAdjustedHullNetCost(nextCls.baseCost, tradeIn, localPerks);
    const transferFee = validTransfers.length * MODULE_TRANSFER_FEE;
    const totalCost = netCost + transferFee;
    if (player.credits < totalCost || shipStats.cargoUsed > nextCls.cargoCapacity) {
      return;
    }

    const resolvedName =
      customName?.trim() || `MV ${nextCls.name.split(' ')[0]}`;
    const nextShip = {
      classId: nextCls.id,
      customName: resolvedName,
      hull: nextCls.maxHull,
      fuel: nextCls.maxFuel,
      upgrades: validTransfers,
      cargo: player.ship.cargo,
    };
    const nextStats = getShipStats(nextShip, player.activeContracts);
    nextShip.hull = nextStats.maxHull;
    nextShip.fuel = nextStats.maxFuel;

    setPlayer({
      ...player,
      credits: player.credits - totalCost,
      ship: nextShip,
    });
    soundFX.playSuccess();
    showNotice(
      validTransfers.length > 0
        ? `Commissioned ${resolvedName} (${nextCls.name}) with ${validTransfers.length} transferred module(s)!`
        : `Commissioned ${resolvedName} (${nextCls.name})!`,
      'good'
    );
  };

  // Contract & License Handlers
  const handleAcceptContract = (contract: Contract) => {
    if (!player || !galaxy || !shipStats) return;
    const active = player.activeContracts.filter((c) => c.status === 'Active');
    if (active.length >= 4) return;

    if (contract.requiredStandingTier) {
      const targetFac =
        contract.factionId ?? galaxy.systems[player.currentSystemId].faction;
      const perks = getFactionPerks(targetFac, player.reputation[targetFac] ?? 0);
      const meetsStanding =
        contract.requiredStandingTier === 'Trusted'
          ? perks.tier === 'Trusted'
          : perks.tier === 'Favorable' || perks.tier === 'Trusted';
      if (!meetsStanding) {
        soundFX.playAlert();
        showNotice(
          `Requires ${contract.requiredStandingTier} standing with ${perks.factionName}.`,
          'warn'
        );
        return;
      }
    }

    const reqLicense: JobLicense =
      contract.licenseRequired ??
      (contract.type === 'Taxi'
        ? 'Taxi'
        : contract.type === 'Courier'
        ? 'Courier'
        : 'Cargo');
    const ownedLicenses = player.licenses ?? ['Cargo'];
    if (!ownedLicenses.includes(reqLicense)) {
      soundFX.playAlert();
      showNotice(`Requires ${reqLicense} License to accept this charter.`, 'warn');
      return;
    }

    if (contract.type === 'Taxi' && contract.passengers) {
      const usedBerths = getPassengersUsed(player.activeContracts);
      if (usedBerths + contract.passengers > shipStats.passengerCapacity) {
        soundFX.playAlert();
        showNotice('Not enough open passenger berths for this Taxi charter.', 'warn');
        return;
      }
    }

    if (contract.loadMode === 'auto' && contract.quantity) {
      const freeHold = shipStats.cargoCapacity - shipStats.cargoUsed;
      if (freeHold < contract.quantity) {
        soundFX.playAlert();
        showNotice(
          `Need ${contract.quantity}t free hold space for Auto-Load Charter (${freeHold}t available).`,
          'warn'
        );
        return;
      }
    }

    const remaining = (galaxy.availableContracts[player.currentSystemId] ?? []).filter(
      (c) => c.id !== contract.id
    );

    setGalaxy({
      ...galaxy,
      availableContracts: {
        ...galaxy.availableContracts,
        [player.currentSystemId]: remaining,
      },
    });

    setPlayer({
      ...player,
      activeContracts: [
        ...player.activeContracts,
        { ...contract, status: 'Active', acceptedDay: galaxy.day },
      ],
    });
    soundFX.playClick();
    showNotice(`Charter accepted: ${contract.title}`, 'info');
  };

  const handleBuyLicense = (license: JobLicense) => {
    if (!player || !galaxy) return;
    const owned = player.licenses ?? ['Cargo'];
    if (owned.includes(license)) return;
    const def = JOB_LICENSES.find((l) => l.id === license);
    if (!def) return;
    const fee = getAdjustedLicenseFee(def.fee, player.reputation.guilds ?? 0);
    if (player.credits < fee) return;

    setPlayer({
      ...player,
      credits: player.credits - fee,
      licenses: [...owned, license],
    });
    setGalaxy({
      ...galaxy,
      logs: [
        {
          id: `lic_${Date.now()}`,
          day: galaxy.day,
          type: 'contract',
          message: `Acquired ${def.name} for ${fee.toLocaleString()} cr.`,
        },
        ...galaxy.logs.slice(0, 59),
      ],
    });
    soundFX.playSuccess();
    showNotice(`Acquired ${def.name}!`, 'good');
  };

  const handleCompleteContract = (contractId: string) => {
    if (!player || !galaxy) return;
    const ctr = player.activeContracts.find((c) => c.id === contractId);
    if (!ctr || ctr.status !== 'Active') return;
    if (ctr.destinationSystemId !== player.currentSystemId) return;

    const nextCargo = { ...player.ship.cargo };
    if (ctr.commodityId && ctr.quantity && ctr.loadMode !== 'auto') {
      const hold = nextCargo[ctr.commodityId];
      if (!hold || hold.quantity < ctr.quantity) return;
      const rem = hold.quantity - ctr.quantity;
      if (rem <= 0) delete nextCargo[ctr.commodityId];
      else nextCargo[ctr.commodityId] = { ...hold, quantity: rem };
    }

    const destSys = galaxy.systems[player.currentSystemId];
    const repFaction = ctr.factionId ?? destSys.faction;
    const repRes = applyReputationChange(
      player.reputation,
      repFaction,
      ctr.reputationReward
    );
    const nextRep = repRes.nextReputation;

    const prevCareer = player.careerStats ?? DEFAULT_CAREER_STATS;
    setPlayer({
      ...player,
      credits: player.credits + ctr.rewardCredits,
      netProfit: player.netProfit + ctr.rewardCredits,
      reputation: nextRep,
      careerStats: {
        ...prevCareer,
        contractsCompleted: prevCareer.contractsCompleted + 1,
      },
      ship: {
        ...player.ship,
        cargo: nextCargo,
      },
      activeContracts: player.activeContracts.map((c) =>
        c.id === contractId ? { ...c, status: 'Completed' } : c
      ),
    });

    setGalaxy({
      ...galaxy,
      logs: [
        {
          id: `ctr_done_${Date.now()}`,
          day: galaxy.day,
          type: 'contract',
          message: `Completed ${ctr.title} (+${ctr.rewardCredits.toLocaleString()} cr).`,
        },
        ...galaxy.logs,
      ],
    });

    soundFX.playSuccess();
    showNotice(
      `Charter completed! Earned ${ctr.rewardCredits.toLocaleString()} cr.`,
      'good'
    );
  };

  const handleJettisonCargo = (commodityId: string) => {
    if (!player) return;
    const def = COMMODITY_MAP[commodityId];
    const nextCargo = { ...player.ship.cargo };
    delete nextCargo[commodityId];
    setPlayer({
      ...player,
      ship: {
        ...player.ship,
        cargo: nextCargo,
      },
    });
    soundFX.playClick();
    showNotice(`Jettisoned ${def?.name ?? commodityId} from cargo hold.`, 'info');
  };

  const handleCasinoDelta = (deltaCredits: number, summary: string) => {
    setPlayer((prev) =>
      prev
        ? {
            ...prev,
            credits: Math.max(0, prev.credits + deltaCredits),
            casinoNetProfit: (prev.casinoNetProfit ?? 0) + deltaCredits,
          }
        : prev
    );
    if (Math.abs(deltaCredits) >= 500) {
      setGalaxy((prev) =>
        prev
          ? {
              ...prev,
              logs: [
                {
                  id: `cas_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  day: prev.day,
                  type: 'trade',
                  message: summary,
                },
                ...prev.logs.slice(0, 59),
              ],
            }
          : prev
      );
    }
  };

  const handleTakeLoan = (amount: number, repayment: number) => {
    if (!player || !galaxy) return;
    const currentDebt = player.debt ?? 0;
    const nextDebt = currentDebt + repayment;
    setPlayer({
      ...player,
      credits: player.credits + amount,
      debt: nextDebt,
    });
    setGalaxy({
      ...galaxy,
      logs: [
        {
          id: `loan_${Date.now()}`,
          day: galaxy.day,
          type: 'trade',
          message: `Took loan of ${amount.toLocaleString()} cr (Debt: ${nextDebt.toLocaleString()} cr).`,
        },
        ...galaxy.logs.slice(0, 59),
      ],
    });
    showNotice(`Loan approved! Received +${amount.toLocaleString()} cr.`, 'good');
  };

  const handleRepayDebt = (amount: number) => {
    if (!player || !galaxy) return;
    const currentDebt = player.debt ?? 0;
    const pay = Math.min(amount, currentDebt, player.credits);
    if (pay <= 0) return;
    const nextDebt = currentDebt - pay;
    setPlayer({
      ...player,
      credits: player.credits - pay,
      debt: nextDebt,
    });
    setGalaxy({
      ...galaxy,
      logs: [
        {
          id: `repay_${Date.now()}`,
          day: galaxy.day,
          type: 'trade',
          message: `Repaid ${pay.toLocaleString()} cr toward station debt.`,
        },
        ...galaxy.logs.slice(0, 59),
      ],
    });
    showNotice(`Repaid ${pay.toLocaleString()} cr toward debt.`, 'good');
  };

  const handleBankDeposit = (amount: number) => {
    if (!player || !galaxy) return;
    const deposit = Math.min(Math.max(0, Math.floor(amount)), player.credits);
    if (deposit <= 0) return;
    const nextBalance = (player.bankBalance ?? 0) + deposit;
    setPlayer({
      ...player,
      credits: player.credits - deposit,
      bankBalance: nextBalance,
    });
    setGalaxy({
      ...galaxy,
      logs: [
        {
          id: `dep_${Date.now()}`,
          day: galaxy.day,
          type: 'trade',
          message: `Deposited ${deposit.toLocaleString()} cr into Savings Vault (Balance: ${nextBalance.toLocaleString()} cr).`,
        },
        ...galaxy.logs.slice(0, 59),
      ],
    });
    showNotice(`Deposited ${deposit.toLocaleString()} cr to Savings Vault.`, 'good');
  };

  const handleBankWithdraw = (amount: number) => {
    if (!player || !galaxy) return;
    const currentBank = player.bankBalance ?? 0;
    const withdraw = Math.min(Math.max(0, Math.floor(amount)), currentBank);
    if (withdraw <= 0) return;
    const nextBalance = currentBank - withdraw;
    setPlayer({
      ...player,
      credits: player.credits + withdraw,
      bankBalance: nextBalance,
    });
    setGalaxy({
      ...galaxy,
      logs: [
        {
          id: `wdr_${Date.now()}`,
          day: galaxy.day,
          type: 'trade',
          message: `Withdrew ${withdraw.toLocaleString()} cr from Savings Vault (Balance: ${nextBalance.toLocaleString()} cr).`,
        },
        ...galaxy.logs.slice(0, 59),
      ],
    });
    showNotice(`Withdrew ${withdraw.toLocaleString()} cr to wallet.`, 'info');
  };

  const handleTakeSyndicateLoan = (amount: number, repayment: number) => {
    if (!player || !galaxy) return;
    const nextDebt = (player.syndicateDebt ?? 0) + repayment;
    setPlayer({
      ...player,
      credits: player.credits + amount,
      syndicateDebt: nextDebt,
    });
    setGalaxy({
      ...galaxy,
      logs: [
        {
          id: `syn_loan_${Date.now()}`,
          day: galaxy.day,
          type: 'trade',
          message: `Borrowed ${amount.toLocaleString()} cr from Syndicate Credit Desk (Tab: ${nextDebt.toLocaleString()} cr).`,
        },
        ...galaxy.logs.slice(0, 59),
      ],
    });
    soundFX.playTrade();
    showNotice(`Syndicate credit disbursed (+${amount.toLocaleString()} cr).`, 'good');
  };

  const handleRepaySyndicateDebt = (amount: number) => {
    if (!player || !galaxy) return;
    const currentDebt = player.syndicateDebt ?? 0;
    const pay = Math.min(amount, currentDebt, player.credits);
    if (pay <= 0) return;
    const nextDebt = currentDebt - pay;
    setPlayer({
      ...player,
      credits: player.credits - pay,
      syndicateDebt: nextDebt,
    });
    setGalaxy({
      ...galaxy,
      logs: [
        {
          id: `syn_repay_${Date.now()}`,
          day: galaxy.day,
          type: 'trade',
          message: `Paid ${pay.toLocaleString()} cr toward Syndicate credit tab.`,
        },
        ...galaxy.logs.slice(0, 59),
      ],
    });
    soundFX.playTrade();
    showNotice(`Paid ${pay.toLocaleString()} cr toward Syndicate tab.`, 'good');
  };

  const handleBuyTransponder = (cost: number) => {
    if (!player || !galaxy || player.credits < cost) return;
    const nextJumps = (player.transponderJumps ?? 0) + 5;
    setPlayer({
      ...player,
      credits: player.credits - cost,
      transponderJumps: nextJumps,
    });
    setGalaxy({
      ...galaxy,
      logs: [
        {
          id: `transponder_${Date.now()}`,
          day: galaxy.day,
          type: 'trade',
          message: `Installed Forged Directorate Transponder (+5 customs-spoofed jumps).`,
        },
        ...galaxy.logs.slice(0, 59),
      ],
    });
    soundFX.playSuccess();
    showNotice(`Forged Transponder active (${nextJumps} jumps protected).`, 'good');
  };

  const handleClearLocalStanding = (cost: number) => {
    if (!player || !galaxy || player.credits < cost) return;
    const factions = Object.keys(FACTIONS) as FactionId[];
    let worstFaction: FactionId = 'terran';
    let worstRep = Infinity;
    for (const fid of factions) {
      const val = player.reputation[fid] ?? 0;
      if (val < worstRep) {
        worstRep = val;
        worstFaction = fid;
      }
    }

    const nextRep = {
      ...player.reputation,
      [worstFaction]: Math.min(50, (player.reputation[worstFaction] ?? 0) + 10),
      syndicate: Math.min(50, (player.reputation.syndicate ?? 0) + 3),
    };
    const nextCleared = { ...(player.clearedHostilePorts ?? {}) };
    for (const sys of Object.values(galaxy.systems)) {
      if (sys.faction === worstFaction) {
        nextCleared[sys.id] = galaxy.day + 5;
      }
    }

    setPlayer({
      ...player,
      credits: player.credits - cost,
      reputation: nextRep,
      clearedHostilePorts: nextCleared,
    });
    setGalaxy({
      ...galaxy,
      logs: [
        {
          id: `amnesty_${Date.now()}`,
          day: galaxy.day,
          type: 'contract',
          message: `Syndicate brokers repaired standing with ${FACTIONS[worstFaction].name} (+10 Rep).`,
        },
        ...galaxy.logs.slice(0, 59),
      ],
    });
    soundFX.playSuccess();
    showNotice(`Amnesty cleared: +10 ${FACTIONS[worstFaction].name} Rep.`, 'good');
  };

  const handlePayHarborBribe = (systemId: string, cost: number) => {
    if (!player || !galaxy || player.credits < cost) return;
    const sys = galaxy.systems[systemId];
    if (!sys) return;
    setPlayer({
      ...player,
      credits: player.credits - cost,
      clearedHostilePorts: {
        ...(player.clearedHostilePorts ?? {}),
        [systemId]: galaxy.day + 5,
      },
    });
    setGalaxy({
      ...galaxy,
      logs: [
        {
          id: `bribe_port_${Date.now()}`,
          day: galaxy.day,
          type: 'trade',
          message: `Paid ${cost.toLocaleString()} cr harbor clearance bribe at ${sys.name} (5-day dock pass).`,
        },
        ...galaxy.logs.slice(0, 59),
      ],
    });
    soundFX.playTrade();
    showNotice(`5-day harbor clearance granted at ${sys.name}.`, 'good');
  };

  if (screen === 'TITLE_MENU') {
    return (
      <>
        <StarfieldBackground />
        <div className="relative z-10 h-screen w-screen overflow-hidden">
          <TitleScreen
            slotSummaries={slotSummaries}
            mostRecentSlotId={mostRecentSlotId}
            onStartNewGame={handleStartNewGame}
            onContinueSlot={handleContinueSlot}
            onDeleteSlot={handleDeleteSlot}
          />
        </div>
        <LoadingOverlay
          visible={Boolean(loadingOverlay)}
          title={loadingOverlay?.title ?? ''}
          subtitle={loadingOverlay?.subtitle ?? ''}
        />
      </>
    );
  }

  if (screen === 'GAME_OVER' && player && galaxy) {
    const unlockedCount = Object.keys(player.unlockedMilestones ?? {}).length;
    return (
      <>
        <StarfieldBackground />
        <div className="relative z-10 h-screen w-screen overflow-hidden bg-transparent text-zinc-100 flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-[#171719]/95 border border-[#26262A] rounded-xl p-6 space-y-5">
          <div className="border-b border-[#26262A] pb-4">
            <div className="text-xs text-rose-400 font-medium">
              Vessel Lost · {formatSlotLabel(activeSlotId)}
            </div>
            <h1
              className="text-2xl font-bold text-zinc-50 mt-1"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Voyage Ended
            </h1>
          </div>
          <p className="text-sm text-zinc-400 leading-relaxed">
            {player.ship.customName} suffered catastrophic hull failure on Day{' '}
            {galaxy.day}. Your guild ledger remains archived.
          </p>
          <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums bg-[#111113] border border-[#26262A] rounded-lg p-4">
            <div>
              <div className="text-zinc-500 font-sans">Final Credits</div>
              <div className="text-amber-400 font-semibold mt-0.5">
                {player.credits.toLocaleString()} cr
              </div>
            </div>
            <div>
              <div className="text-zinc-500 font-sans">Net Profit</div>
              <div className="text-zinc-100 font-semibold mt-0.5">
                {player.netProfit.toLocaleString()} cr
              </div>
            </div>
            <div>
              <div className="text-zinc-500 font-sans">Systems Indexed</div>
              <div className="text-zinc-100 font-semibold mt-0.5">
                {player.systemsVisited}
              </div>
            </div>
            <div>
              <div className="text-zinc-500 font-sans">Trades Logged</div>
              <div className="text-zinc-100 font-semibold mt-0.5">
                {player.tradesCompleted}
              </div>
            </div>
            <div className="col-span-2 pt-2 border-t border-[#26262A]/80 flex items-center justify-between">
              <span className="text-zinc-500 font-sans">Career Milestones</span>
              <span className="text-emerald-400 font-semibold">
                {unlockedCount} / {TOTAL_MILESTONES}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              runTransition(
                'Returning to Start Menu',
                'Clearing lost vessel archive',
                () => {
                  const updated = deleteSaveSlot(activeSlotId);
                  setSlotSummaries(updated);
                  setShowLanding(false);
                  setPendingEncounter(null);
                  setTravelAnim(null);
                  setActiveTab('GALAXY_MAP');
                  setScreen('TITLE_MENU');
                },
                380
              );
            }}
            className="w-full px-4 py-2.5 text-sm font-semibold rounded-lg bg-amber-400 text-zinc-950 hover:bg-amber-300 transition-colors"
          >
            Return to Start Menu
          </button>
        </div>
      </div>
      <LoadingOverlay
        visible={Boolean(loadingOverlay)}
        title={loadingOverlay?.title ?? ''}
        subtitle={loadingOverlay?.subtitle ?? ''}
      />
      </>
    );
  }

  if (!player || !galaxy || !shipStats) return null;

  const currentSystem = galaxy.systems[player.currentSystemId];
  const activeContractsCount = player.activeContracts.filter(
    (c) => c.status === 'Active'
  ).length;

  return (
    <>
      <StarfieldBackground />
      <div className="relative z-10 h-screen w-screen flex flex-col bg-transparent text-zinc-100 overflow-hidden">
      <TopBar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setShowLanding(false);
          setActiveTab(tab);
        }}
        isLandingOpen={showLanding}
        onOpenSpaceport={() => {
          setLandingSubTab('OVERVIEW');
          setShowLanding(true);
        }}
        currentSystem={currentSystem}
        onQuickSave={handleQuickSave}
        onExitToTitle={() => handleExitToTitle(false)}
        onSaveAndExit={() => handleExitToTitle(true)}
        onOpenGuide={() => setShowGuide(true)}
        onOpenSaveSlots={() => {
          setSlotSummaries(listSlotSummaries());
          setShowSaveSlots(true);
        }}
        activeSlotId={activeSlotId}
        activeContractCount={activeContractsCount}
      />

      <PlayerStatusBar
        player={player}
        shipStats={shipStats}
        currentSystem={currentSystem}
        day={galaxy.day}
        onOpenPlayerInfo={() => setShowPlayerInfo(true)}
      />

      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        <GalaxyMapCanvas
          key={sessionKey}
          galaxy={galaxy}
          player={player}
          shipStats={shipStats}
          selectedSystemId={selectedSystemId}
          onSelectSystem={setSelectedSystemId}
          onJumpToSystem={handleJumpToSystem}
          onOpenMarket={() => {
            setShowLanding(false);
            setActiveTab('MARKET');
          }}
          onOpenSpaceport={() => {
            setLandingSubTab('OVERVIEW');
            setShowLanding(true);
          }}
          onOpenContracts={() => {
            setLandingSubTab('CONTRACTS');
            setShowLanding(true);
          }}
          travelAnim={travelAnim}
        />

        {activeTab === 'MARKET' && !showLanding && (
          <MarketPanel
            galaxy={galaxy}
            system={currentSystem}
            player={player}
            shipStats={shipStats}
            onBuyCommodity={handleBuyCommodity}
            onSellCommodity={handleSellCommodity}
            onManufacture={handleManufacture}
            onPlotSystem={(sysId) => {
              setSelectedSystemId(sysId);
              setShowLanding(false);
              setActiveTab('GALAXY_MAP');
            }}
            onOpenShipyard={() => {
              setLandingSubTab('SHIPYARD');
              setShowLanding(true);
            }}
            onClose={() => setActiveTab('GALAXY_MAP')}
          />
        )}

        {/* System Landing / Spaceport Popup (Endless Sky-style) */}
        {showLanding && !pendingEncounter && (
        <SystemLandingModal
          galaxy={galaxy}
          player={player}
          shipStats={shipStats}
          system={currentSystem}
          activeSubTab={
            landingSubTab === 'BANK' && !isBankAvailableAtSystem(currentSystem)
              ? 'OVERVIEW'
              : landingSubTab
          }
          onSelectSubTab={setLandingSubTab}
          onDepart={() => {
            setShowLanding(false);
            setActiveTab('GALAXY_MAP');
          }}
          onOpenMarket={() => {
            setShowLanding(false);
            setActiveTab('MARKET');
          }}
          onPlotSystem={(sysId) => {
            setSelectedSystemId(sysId);
            setShowLanding(false);
            setActiveTab('GALAXY_MAP');
          }}
          onRefuel={handleRefuel}
          onRepair={handleRepair}
          onBuyUpgrade={handleBuyUpgrade}
          onBuyShip={handleBuyShip}
          onAcceptContract={handleAcceptContract}
          onCompleteContract={handleCompleteContract}
          onBuyLicense={handleBuyLicense}
          onCasinoDelta={handleCasinoDelta}
          onTakeLoan={handleTakeLoan}
          onRepayDebt={handleRepayDebt}
          onBankDeposit={handleBankDeposit}
          onBankWithdraw={handleBankWithdraw}
          onBuyCommodity={handleBuyCommodity}
          onSellCommodity={handleSellCommodity}
          onTakeSyndicateLoan={handleTakeSyndicateLoan}
          onRepaySyndicateDebt={handleRepaySyndicateDebt}
          onBuyTransponder={handleBuyTransponder}
          onClearLocalStanding={handleClearLocalStanding}
          onPayHarborBribe={handlePayHarborBribe}
          onChallengeBlockade={handleChallengeBlockade}
        />
        )}
      </div>

      {/* Mid-Jump Encounter & Tactical Combat Modal */}
      {pendingEncounter && (
        <EncounterModal
          encounter={pendingEncounter.encounter}
          playerCredits={player.credits}
          playerFuel={player.ship.fuel}
          combatState={pendingEncounter.combat}
          result={pendingEncounter.result}
          hasRemainingHops={pendingEncounter.remainingPath.length > 1}
          onChooseOption={handleChooseEncounterOption}
          onCombatAction={handleCombatAction}
          onContinue={handleContinueAfterEncounter}
        />
      )}

      {/* Player & Vessel Info Modal */}
      {showPlayerInfo && (
        <PlayerInfoModal
          player={player}
          galaxy={galaxy}
          shipStats={shipStats}
          currentSystem={currentSystem}
          onClose={() => setShowPlayerInfo(false)}
          onJettisonCargo={handleJettisonCargo}
          onSelectTitle={(titleId) => {
            setPlayer({ ...player, activeTitleId: titleId });
          }}
        />
      )}

      {/* In-Game Trader's Guide Modal */}
      {showGuide && <TradersGuideModal onClose={() => setShowGuide(false)} />}

      {/* In-Game Save Slots Switcher / Backup Modal */}
      {showSaveSlots && (
        <SaveSlotsModal
          activeSlotId={activeSlotId}
          slotSummaries={slotSummaries}
          onClose={() => setShowSaveSlots(false)}
          onSaveCopyToSlot={handleSaveCopyToSlot}
          onLoadSlot={handleContinueSlot}
          onDeleteSlot={handleDeleteSlot}
        />
      )}

      {/* Non-intrusive Action Toast */}
      {notice && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-[80] px-4 py-2.5 rounded-lg border text-xs font-medium shadow-lg transition-opacity ${
            notice.tone === 'good'
              ? 'bg-[#171719] border-emerald-500/50 text-emerald-300'
              : notice.tone === 'warn'
              ? 'bg-[#171719] border-rose-500/50 text-rose-300'
              : 'bg-[#171719] border-[#26262A] text-zinc-200'
          }`}
        >
          {notice.text}
        </div>
      )}
    </div>
    <LoadingOverlay
      visible={Boolean(loadingOverlay)}
      title={loadingOverlay?.title ?? ''}
      subtitle={loadingOverlay?.subtitle ?? ''}
    />
    </>
  );
}
