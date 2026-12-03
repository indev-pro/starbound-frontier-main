import {
  COMMODITIES,
  FACTIONS,
  MANUFACTURING_RECIPES,
  SHIP_CLASSES,
  SHIP_UPGRADES,
} from '../data/commodities';
import {
  CommodityClass,
  Contract,
  FactionId,
  GalaxyState,
  PlayerShip,
  PlayerState,
  StarSystem,
  SystemEvent,
  SystemEventType,
  TravelEncounter,
} from '../types/game';
import {
  getBorderTransition,
  getFactionPerks,
  getNeighboringFactions,
  isFrontierBorderSystem,
  resolveStandingTier,
} from './factionEngine';
import {
  computeMarketPrice,
  generateContractsForSystem,
  getEconomyProfile,
} from './galaxyGenerator';
import { SeededRNG } from './prng';

export const HOSTILE_REP_THRESHOLD = -15;

export interface ComputedShipStats {
  shipClassName: string;
  role: string;
  imagePath: string;
  cargoCapacity: number;
  cargoUsed: number;
  openCargoUsed: number;
  charterCargoUsed: number;
  passengerCapacity: number;
  maxFuel: number;
  maxHull: number;
  maxShields: number;
  jumpEfficiency: number;
  enginePower: number;
  firepower: number;
  scannerRange: number;
  hasTradeLedger: boolean;
  upgradeSlots: number;
}

export function getPassengersUsed(activeContracts: Contract[]): number {
  return activeContracts
    .filter((c) => c.status === 'Active' && c.type === 'Taxi')
    .reduce((sum, c) => sum + (c.passengers ?? 0), 0);
}

export function getLockedCharterCargoUsed(activeContracts: Contract[]): number {
  return activeContracts
    .filter((c) => c.status === 'Active' && c.loadMode === 'auto' && (c.quantity ?? 0) > 0)
    .reduce((sum, c) => sum + (c.quantity ?? 0), 0);
}

export function getShipStats(
  ship: PlayerShip,
  activeContracts: Contract[] = []
): ComputedShipStats {
  const base = SHIP_CLASSES.find((s) => s.id === ship.classId) ?? SHIP_CLASSES[0];
  let cargoCapacity = base.cargoCapacity;
  let passengerCapacity = base.passengerCapacity ?? 4;
  let maxFuel = base.maxFuel;
  let maxHull = base.maxHull;
  let maxShields = base.maxShields ?? 50;
  let jumpEfficiency = base.jumpEfficiency;
  let enginePower = base.enginePower;
  let firepower = base.firepower;
  let scannerRange = 0;
  let hasTradeLedger = false;

  for (const upgId of ship.upgrades) {
    const upg = SHIP_UPGRADES.find((u) => u.id === upgId);
    if (!upg) continue;
    if (upg.cargoBonus) cargoCapacity += upg.cargoBonus;
    if (upg.passengerBonus) passengerCapacity += upg.passengerBonus;
    if (upg.fuelBonus) maxFuel += upg.fuelBonus;
    if (upg.hullBonus) maxHull += upg.hullBonus;
    if (upg.shieldBonus) maxShields += upg.shieldBonus;
    if (upg.efficiencyBonus) jumpEfficiency = Math.max(6, jumpEfficiency - upg.efficiencyBonus);
    if (upg.engineBonus) enginePower += upg.engineBonus;
    if (upg.firepowerBonus) firepower += upg.firepowerBonus;
    if (upg.scannerRange) scannerRange = Math.max(scannerRange, upg.scannerRange);
    if (upg.unlocksTradeLedger) hasTradeLedger = true;
  }

  const openCargoUsed = Object.values(ship.cargo).reduce(
    (sum, item) => sum + item.quantity,
    0
  );
  const charterCargoUsed = getLockedCharterCargoUsed(activeContracts);
  const cargoUsed = openCargoUsed + charterCargoUsed;

  return {
    shipClassName: base.name,
    role: base.role,
    imagePath: base.imagePath,
    cargoCapacity,
    cargoUsed,
    openCargoUsed,
    charterCargoUsed,
    passengerCapacity,
    maxFuel,
    maxHull,
    maxShields,
    jumpEfficiency,
    enginePower,
    firepower,
    scannerRange,
    hasTradeLedger,
    upgradeSlots: base.upgradeSlots,
  };
}

export function getFactionStandingTier(rep: number): {
  label: 'Trusted' | 'Favorable' | 'Neutral' | 'Wary' | 'Hostile';
  toneClass: string;
} {
  const { tier, toneClass } = resolveStandingTier(rep);
  return { label: tier, toneClass };
}

export function isBankAvailableAtSystem(system: StarSystem): boolean {
  return system.security !== 'Lawless';
}

export function isBlackMarketAvailableAtSystem(
  system: StarSystem,
  player: PlayerState
): { available: boolean; reason?: string } {
  if (system.security === 'Lawless' || system.security === 'Contested') {
    return { available: true };
  }
  const synRep = player.reputation.syndicate ?? 0;
  const hasTransponder = (player.transponderJumps ?? 0) > 0;
  const hasStims = (player.ship.cargo['neural_stims']?.quantity ?? 0) > 0;
  if (synRep >= 10 || hasTransponder || hasStims) {
    return { available: true };
  }
  return {
    available: false,
    reason: 'Locked in High Security space (requires Syndicate +10 rep or Forged Transponder).',
  };
}

export function canDockAtSystem(
  system: StarSystem,
  player: PlayerState,
  day: number
): { allowed: boolean; rep: number; bribeCost: number; bribedUntilDay?: number } {
  const rep = player.reputation[system.faction] ?? 0;
  const bribedUntilDay = player.clearedHostilePorts?.[system.id];
  const isBribed = typeof bribedUntilDay === 'number' && bribedUntilDay >= day;
  const bribeCost = Math.max(650, Math.round(750 + Math.abs(Math.min(0, rep)) * 45));

  if (rep < HOSTILE_REP_THRESHOLD && !isBribed) {
    return {
      allowed: false,
      rep,
      bribeCost,
    };
  }
  return {
    allowed: true,
    rep,
    bribeCost,
    bribedUntilDay: isBribed ? bribedUntilDay : undefined,
  };
}

export function getJumpCost(
  from: StarSystem,
  to: StarSystem,
  jumpEfficiency: number
): { distance: number; fuelCost: number; days: number } {
  const distance = Math.round(Math.hypot(to.x - from.x, to.y - from.y));
  const fuelCost = Math.max(6, Math.round((distance / 100) * jumpEfficiency));
  const days = Math.max(1, Math.ceil(distance / 170));
  return { distance, fuelCost, days };
}

export interface RoutePlan {
  path: string[];
  totalDistance: number;
  totalFuel: number;
  totalDays: number;
  reachable: boolean;
}

export function findShortestRoute(
  systems: Record<string, StarSystem>,
  startId: string,
  targetId: string,
  jumpEfficiency: number
): RoutePlan {
  if (startId === targetId) {
    return { path: [startId], totalDistance: 0, totalFuel: 0, totalDays: 0, reachable: true };
  }

  const distMap: Record<string, number> = {};
  const prevMap: Record<string, string | null> = {};
  const unvisited = new Set<string>(Object.keys(systems));

  for (const id of unvisited) {
    distMap[id] = Infinity;
    prevMap[id] = null;
  }
  distMap[startId] = 0;

  while (unvisited.size > 0) {
    let curr: string | null = null;
    let bestDist = Infinity;
    for (const id of unvisited) {
      if (distMap[id] < bestDist) {
        bestDist = distMap[id];
        curr = id;
      }
    }
    if (!curr || bestDist === Infinity || curr === targetId) break;
    unvisited.delete(curr);

    const currSys = systems[curr];
    for (const neighborId of currSys.neighbors) {
      if (!unvisited.has(neighborId)) continue;
      const neighborSys = systems[neighborId];
      const edgeCost = Math.hypot(neighborSys.x - currSys.x, neighborSys.y - currSys.y);
      const alt = distMap[curr] + edgeCost;
      if (alt < distMap[neighborId]) {
        distMap[neighborId] = alt;
        prevMap[neighborId] = curr;
      }
    }
  }

  if (distMap[targetId] === Infinity) {
    return { path: [], totalDistance: 0, totalFuel: 0, totalDays: 0, reachable: false };
  }

  const path: string[] = [];
  let step: string | null = targetId;
  while (step) {
    path.unshift(step);
    step = prevMap[step];
  }

  let totalDistance = 0;
  let totalFuel = 0;
  let totalDays = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const hop = getJumpCost(systems[path[i]], systems[path[i + 1]], jumpEfficiency);
    totalDistance += hop.distance;
    totalFuel += hop.fuelCost;
    totalDays += hop.days;
  }

  return { path, totalDistance, totalFuel, totalDays, reachable: true };
}

function maybeSpawnEvent(
  rng: SeededRNG,
  isBorderNode = false
): SystemEvent | null {
  const presets: {
    type: SystemEventType;
    desc: string;
    classes: CommodityClass[];
    priceMult: number;
    prodMult: number;
  }[] = [
    {
      type: 'Ore Boom',
      desc: 'Rich asteroid vein tapped; raw mineral prices plummeting.',
      classes: ['Raw Materials'],
      priceMult: 0.72,
      prodMult: 1.75,
    },
    {
      type: 'Famine',
      desc: 'Orbital crop blight spiking demand for food supplies.',
      classes: ['Consumer & Agri'],
      priceMult: 1.52,
      prodMult: 0.35,
    },
    {
      type: 'Pirate Blockade',
      desc: 'Corsair fleet enforcing a temporary blockade; local market closed and inbound ships face interception.',
      classes: ['Refined Goods', 'Industrial'],
      priceMult: 1.44,
      prodMult: 0.75,
    },
    {
      type: 'Tech Surge',
      desc: 'Fab throughput doubled by new lithography breakthrough.',
      classes: ['High-Tech & Luxury'],
      priceMult: 0.78,
      prodMult: 1.55,
    },
    {
      type: 'Solar Storm',
      desc: 'Coronal mass ejection forcing heavy coolant and fuel consumption.',
      classes: ['Refined Goods'],
      priceMult: 1.38,
      prodMult: 0.8,
    },
    {
      type: 'Trade Festival',
      desc: 'System-wide mercantile expo lifting luxury and spice prices.',
      classes: ['High-Tech & Luxury', 'Consumer & Agri'],
      priceMult: 1.3,
      prodMult: 1.1,
    },
  ];

  if (isBorderNode) {
    presets.push(
      {
        type: 'Border Skirmish',
        desc: 'Rival faction patrol squadrons clashing along the sector frontier; alloy and fuel demand spiking.',
        classes: ['Refined Goods', 'Industrial'],
        priceMult: 1.38,
        prodMult: 0.75,
      },
      {
        type: 'Border Skirmish',
        desc: 'Contested frontier beacon under naval standoff; heightened customs and combat hazards.',
        classes: ['Refined Goods', 'Industrial'],
        priceMult: 1.36,
        prodMult: 0.78,
      }
    );
  }

  const pick = rng.pick(presets);
  return {
    type: pick.type,
    description: pick.desc,
    daysRemaining: rng.int(5, 11),
    affectedClasses: pick.classes,
    priceMultiplier: pick.priceMult,
    productionMultiplier: pick.prodMult,
  };
}

export function scanSystemsFromCurrent(
  galaxy: GalaxyState,
  player: PlayerState
): { galaxy: GalaxyState; player: PlayerState } {
  const shipStats = getShipStats(player.ship, player.activeContracts);
  const nextSystems = { ...galaxy.systems };
  const nextIntelCache = { ...player.intelCache };

  const visitedQueue: { id: string; depth: number }[] = [
    { id: player.currentSystemId, depth: 0 },
  ];
  const seen = new Set<string>([player.currentSystemId]);

  while (visitedQueue.length > 0) {
    const curr = visitedQueue.shift()!;
    const sys = nextSystems[curr.id];
    if (!sys) continue;

    nextSystems[curr.id] = {
      ...sys,
      discovered: true,
      lastScannedDay: galaxy.day,
    };

    const prices: Record<string, number> = {};
    const stocks: Record<string, number> = {};
    for (const [cid, m] of Object.entries(sys.market)) {
      prices[cid] = m.price;
      stocks[cid] = m.stock;
    }
    nextIntelCache[curr.id] = {
      systemId: curr.id,
      day: galaxy.day,
      prices,
      stocks,
    };

    if (curr.depth < shipStats.scannerRange) {
      for (const nId of sys.neighbors) {
        if (!seen.has(nId)) {
          seen.add(nId);
          visitedQueue.push({ id: nId, depth: curr.depth + 1 });
        }
      }
    }
  }

  return {
    galaxy: {
      ...galaxy,
      systems: nextSystems,
    },
    player: {
      ...player,
      intelCache: nextIntelCache,
    },
  };
}

export function advanceEconomyDays(
  galaxy: GalaxyState,
  player: PlayerState,
  days: number
): { galaxy: GalaxyState; player: PlayerState } {
  let nextGalaxy = {
    ...galaxy,
    systems: { ...galaxy.systems },
    availableContracts: { ...galaxy.availableContracts },
    logs: [...galaxy.logs],
  };
  let nextPlayer = {
    ...player,
    activeContracts: [...player.activeContracts],
    intelCache: { ...player.intelCache },
  };

  let totalBankInterest = 0;
  let totalSyndicateInterest = 0;

  for (let d = 0; d < days; d++) {
    nextGalaxy.day += 1;
    const rng = new SeededRNG(`${nextGalaxy.seed}_day_${nextGalaxy.day}`);
    const systemList = nextGalaxy.systemOrder.map((id) => nextGalaxy.systems[id]);

    // Accrue daily compounding interest on bank vault deposits (including Guild standing dividend)
    const currentBank = nextPlayer.bankBalance ?? 0;
    if (currentBank > 0) {
      const guildPerks = getFactionPerks('guilds', nextPlayer.reputation.guilds ?? 0);
      const baseRate = (nextPlayer.debt ?? 0) > 0 ? 0.008 : 0.015;
      const dailyRate = baseRate + guildPerks.vaultBonusDailyRate;
      const dailyInterest = Math.max(1, Math.round(currentBank * dailyRate));
      nextPlayer.bankBalance = currentBank + dailyInterest;
      nextPlayer.bankInterestEarned = (nextPlayer.bankInterestEarned ?? 0) + dailyInterest;
      totalBankInterest += dailyInterest;
    }

    // Accrue steep daily interest on Syndicate Black Market loans (3.5% / day, reduced at Syndicate Favorable/Trusted)
    const currentSynDebt = nextPlayer.syndicateDebt ?? 0;
    if (currentSynDebt > 0) {
      const synPerks = getFactionPerks('syndicate', nextPlayer.reputation.syndicate ?? 0);
      const synRate = 0.035 * (1 - synPerks.blackMarketFeeDiscount);
      const synInterest = Math.max(12, Math.round(currentSynDebt * synRate));
      nextPlayer.syndicateDebt = currentSynDebt + synInterest;
      totalSyndicateInterest += synInterest;
    }

    const extraGuildSlot =
      getFactionPerks('guilds', nextPlayer.reputation.guilds ?? 0)
        .extraGuildContracts > 0;

    for (const sys of systemList) {
      const updatedSys: StarSystem = {
        ...sys,
        market: { ...sys.market },
      };
      const isBorderNode = isFrontierBorderSystem(sys, nextGalaxy.systems);

      // Update active event & resolve border skirmish sovereignty shifts
      if (updatedSys.activeEvent) {
        const rem = updatedSys.activeEvent.daysRemaining - 1;
        if (rem <= 0) {
          const prevEvt = updatedSys.activeEvent.type;
          if (prevEvt === 'Pirate Blockade') {
            nextGalaxy.logs.unshift({
              id: `evt_end_${nextGalaxy.day}_${updatedSys.id}`,
              day: nextGalaxy.day,
              type: 'event',
              message: `Pirate Blockade lifted at ${updatedSys.name}; orbital markets reopened.`,
            });
          } else if (prevEvt === 'Border Skirmish' && updatedSys.id !== 'sys_0') {
            const rivalNeighbors = getNeighboringFactions(
              updatedSys,
              nextGalaxy.systems
            );
            if (
              rivalNeighbors.length > 0 &&
              updatedSys.security !== 'High Security' &&
              rng.next() < 0.35
            ) {
              const oldFaction: FactionId = updatedSys.faction;
              const newFaction = rng.pick(rivalNeighbors);
              updatedSys.faction = newFaction;
              updatedSys.factionChangedDay = nextGalaxy.day;
              updatedSys.security =
                newFaction === 'terran' || newFaction === 'concord'
                  ? 'Contested'
                  : newFaction === 'syndicate'
                  ? 'Lawless'
                  : updatedSys.security;
              nextGalaxy.logs.unshift({
                id: `sov_flip_${nextGalaxy.day}_${updatedSys.id}`,
                day: nextGalaxy.day,
                type: 'event',
                message: `Territory shift: ${FACTIONS[newFaction].name} assumed frontier control of ${updatedSys.name} from ${FACTIONS[oldFaction].name}.`,
              });
            }
          }
          updatedSys.activeEvent = null;
        } else {
          updatedSys.activeEvent = { ...updatedSys.activeEvent, daysRemaining: rem };
        }
      } else if (rng.next() < (isBorderNode ? 0.048 : 0.032)) {
        const spawned = maybeSpawnEvent(rng, isBorderNode);
        if (spawned) {
          updatedSys.activeEvent = spawned;
          nextGalaxy.logs.unshift({
            id: `evt_${nextGalaxy.day}_${updatedSys.id}`,
            day: nextGalaxy.day,
            type: 'event',
            message: `${spawned.type} reported in ${updatedSys.name}: ${spawned.description}`,
          });
        }
      }

      // Run daily manufacturing chains inside the system's market
      for (const recipeId of updatedSys.manufacturingOutputs) {
        const recipe = MANUFACTURING_RECIPES.find((r) => r.id === recipeId);
        if (!recipe) continue;
        const canRun = recipe.inputs.every(
          (inp) => (updatedSys.market[inp.commodityId]?.stock ?? 0) >= inp.quantity * 2
        );
        if (canRun) {
          for (const inp of recipe.inputs) {
            const m = updatedSys.market[inp.commodityId];
            updatedSys.market[inp.commodityId] = {
              ...m,
              stock: Math.max(0, m.stock - inp.quantity),
            };
          }
          const outM = updatedSys.market[recipe.outputId];
          if (outM) {
            updatedSys.market[recipe.outputId] = {
              ...outM,
              stock: Math.min(outM.targetStock * 2.5, outM.stock + recipe.outputQuantity),
            };
          }
        }
      }

      // Simulate production, consumption, and price drift per commodity
      for (const comm of COMMODITIES) {
        const entry = updatedSys.market[comm.id];
        if (!entry) continue;
        const profile = getEconomyProfile(
          updatedSys.economy,
          updatedSys.techLevel,
          comm.category,
          comm.id
        );
        const evtActive =
          updatedSys.activeEvent &&
          updatedSys.activeEvent.affectedClasses.includes(comm.category);
        const prodMult = evtActive ? updatedSys.activeEvent!.productionMultiplier : 1;
        const priceMult = evtActive ? updatedSys.activeEvent!.priceMultiplier : 1;

        const netDelta =
          entry.dailyProduction * prodMult -
          entry.dailyConsumption +
          rng.range(-2.5, 2.5);

        // Soft mean reversion toward target stock so markets stay dynamic without freezing
        const reversion = (entry.targetStock - entry.stock) * 0.08;
        const nextStock = Math.max(
          0,
          Math.min(Math.round(entry.targetStock * 2.6), Math.round(entry.stock + netDelta + reversion))
        );

        // Decay player price impact toward 0
        const decayedImpact = entry.playerPriceImpact * 0.78;
        const nextImpact = Math.abs(decayedImpact) < 0.005 ? 0 : decayedImpact;

        const driftNoise = 1 + rng.range(-0.04, 0.04) * comm.volatility * 2;
        const nextPrice = Math.max(
          8,
          Math.round(
            computeMarketPrice(
              comm.basePrice,
              nextStock,
              entry.targetStock,
              profile.priceBias,
              nextImpact,
              priceMult
            ) * driftNoise
          )
        );

        const nextHistory = [...entry.priceHistory.slice(-11), nextPrice];

        updatedSys.market[comm.id] = {
          ...entry,
          stock: nextStock,
          previousPrice: entry.price,
          price: nextPrice,
          priceHistory: nextHistory,
          playerPriceImpact: nextImpact,
        };
      }

      nextGalaxy.systems[updatedSys.id] = updatedSys;

      // Periodically refresh available contracts
      if (nextGalaxy.day % 4 === 0 && rng.next() < 0.45) {
        nextGalaxy.availableContracts[updatedSys.id] = generateContractsForSystem(
          updatedSys,
          systemList,
          nextGalaxy.day,
          rng,
          { extraGuildSlot }
        );
      }
    }

    // Expire overdue active contracts
    nextPlayer.activeContracts = nextPlayer.activeContracts.map((c) => {
      if (c.status === 'Active' && nextGalaxy.day > c.deadlineDay) {
        nextGalaxy.logs.unshift({
          id: `exp_${c.id}_${nextGalaxy.day}`,
          day: nextGalaxy.day,
          type: 'contract',
          message: `Contract expired: ${c.title}. Guild standing penalized.`,
        });
        return { ...c, status: 'Expired' };
      }
      return c;
    });
  }

  if (totalBankInterest > 0) {
    nextGalaxy.logs.unshift({
      id: `bank_int_${nextGalaxy.day}`,
      day: nextGalaxy.day,
      type: 'trade',
      message: `Savings Vault accrued +${totalBankInterest.toLocaleString()} cr interest over ${days}d (Balance: ${(nextPlayer.bankBalance ?? 0).toLocaleString()} cr).`,
    });
  }

  if (totalSyndicateInterest > 0) {
    nextGalaxy.logs.unshift({
      id: `syn_int_${nextGalaxy.day}`,
      day: nextGalaxy.day,
      type: 'trade',
      message: `Belt Syndicate added +${totalSyndicateInterest.toLocaleString()} cr daily vig to your underworld debt (Owed: ${(nextPlayer.syndicateDebt ?? 0).toLocaleString()} cr).`,
    });
  }

  const scanned = scanSystemsFromCurrent(nextGalaxy, nextPlayer);
  scanned.galaxy.logs = scanned.galaxy.logs.slice(0, 60);
  return scanned;
}

export function createPirateBlockadeEncounter(
  system: StarSystem,
  player: PlayerState,
  day: number
): TravelEncounter {
  const stats = getShipStats(player.ship, player.activeContracts);
  const daysLeft = system.activeEvent?.daysRemaining;
  const remainingNote = daysLeft ? ` (${daysLeft}d remaining)` : '';
  return {
    id: `enc_blockade_${day}_${system.id}`,
    title: 'Pirate Blockade Battle',
    kind: 'pirate',
    systemId: system.id,
    isBlockade: true,
    description: `Blockade corsairs hold the orbital approaches around ${system.name}${remainingNote}. Armed gunships lock weapons as your ship enters the blockade perimeter!`,
    options: [
      {
        id: 'fight',
        label: 'Engage Blockade Raiders',
        description: `Enter turn-based tactical combat to break the blockade (Firepower ${stats.firepower}, Shields ${stats.maxShields}).`,
        outcomeType: 'fight',
        riskText: stats.firepower >= 7 ? 'Favorable Odds' : 'Tactical Combat',
      },
      {
        id: 'flee',
        label: 'Run the Blockade (Evasive Burn)',
        description: `Push engines to maximum tolerance to slip past into port under fire (Engine ${stats.enginePower}).`,
        outcomeType: 'flee',
        riskText: stats.enginePower >= 7 ? 'Moderate Risk' : 'High Hull Risk',
      },
    ],
  };
}

export function generateTravelEncounter(
  system: StarSystem,
  player: PlayerState,
  day: number,
  difficulty: GalaxyState['difficulty'],
  fromSystem?: StarSystem,
  allSystems?: Record<string, StarSystem>
): TravelEncounter | null {
  const stats = getShipStats(player.ship, player.activeContracts);
  const localRep = player.reputation[system.faction] ?? 0;
  const localPerks = getFactionPerks(system.faction, localRep);
  const synPerks = getFactionPerks('syndicate', player.reputation.syndicate ?? 0);
  const dockCheck = canDockAtSystem(system, player, day);
  const border = getBorderTransition(fromSystem, system, allSystems ?? {});

  // Pirate Blockade guarantees an arrival battle for all inbound ships
  if (system.activeEvent?.type === 'Pirate Blockade') {
    return createPirateBlockadeEncounter(system, player, day);
  }

  const rng = new SeededRNG(`enc_${system.id}_${day}_${player.tradesCompleted}`);

  // Hostile faction standing triggers patrol intercepts in regulated space
  if (!dockCheck.allowed && system.security !== 'Lawless' && rng.next() < 0.72) {
    const fine = Math.max(550, Math.round(dockCheck.bribeCost * 0.9));
    return {
      id: `enc_hostile_patrol_${day}_${system.id}`,
      title: border.isCrossBorder
        ? 'Hostile Border Patrol Intercept'
        : 'Hostile Faction Patrol Intercept',
      kind: 'customs',
      systemId: system.id,
      fromSystemId: fromSystem?.id,
      isBorderEncounter: border.isCrossBorder,
      description: `Armed patrol cutters lock weapons onto ${player.ship.customName} due to your Hostile standing (${localRep}) in ${system.name} space!`,
      options: [
        {
          id: 'fight',
          label: 'Engage Patrol Cutters',
          description: `Battle through the intercept wing in tactical combat (Firepower ${stats.firepower}, Shields ${stats.maxShields}).`,
          outcomeType: 'fight',
          riskText: 'Tactical Combat',
        },
        {
          id: 'bribe',
          label: `Wire Amnesty Clearance (${fine.toLocaleString()} cr)`,
          description: 'Transfer an emergency harbor settlement to stand down patrol fire and clear docking.',
          outcomeType: 'bribe',
          costCredits: fine,
          riskText: `Costs ${fine.toLocaleString()} cr`,
        },
        {
          id: 'flee',
          label: 'Emergency Burn',
          description: `Attempt to break patrol sensor lock (Engine ${stats.enginePower}).`,
          outcomeType: 'flee',
          riskText: stats.enginePower >= 7 ? 'Moderate Escape' : 'High Hull Risk',
        },
      ],
    };
  }

  let baseChance =
    system.security === 'Lawless'
      ? 0.42
      : system.security === 'Contested'
      ? 0.24
      : 0.12;
  if (border.isCrossBorder) baseChance += 0.08;
  if (system.activeEvent?.type === 'Border Skirmish') baseChance += 0.16;

  const diffMult = difficulty === 'Ironclad' ? 1.2 : difficulty === 'Frontier' ? 0.85 : 1.0;

  if (rng.next() > baseChance * diffMult) return null;

  const roll = rng.next();
  const hasIllegal = (player.ship.cargo['neural_stims']?.quantity ?? 0) > 0;
  const maskedByTransponder = (player.transponderJumps ?? 0) > 0;
  const arrivingFromWilds =
    fromSystem?.security === 'Lawless' || fromSystem?.faction === 'syndicate';
  const customsThreshold =
    (border.isCrossBorder && arrivingFromWilds ? 0.72 : 0.52) *
    localPerks.scanReductionFactor;

  if (
    system.security === 'High Security' &&
    system.faction !== 'independent' &&
    !(localPerks.customsPreCleared && !hasIllegal) &&
    roll < customsThreshold
  ) {
    const borderFlavor = border.isCrossBorder
      ? `Crossing from ${FACTIONS[border.fromFaction].name} space triggered a border manifest sweep near ${system.name}.`
      : 'Routine sector customs inspection along the inbound hyperlane beacon.';
    const bribeCost = localPerks.tier === 'Favorable' ? 220 : 350;
    return {
      id: `enc_customs_${day}`,
      title: border.isCrossBorder
        ? `${FACTIONS[system.faction].name} Border Customs`
        : 'Directorate Customs Patrol',
      kind: 'customs',
      systemId: system.id,
      fromSystemId: fromSystem?.id,
      isBorderEncounter: border.isCrossBorder,
      description:
        hasIllegal && !maskedByTransponder
          ? `${borderFlavor} Restricted Stims detected on initial hull sweep!`
          : hasIllegal && maskedByTransponder
          ? `${borderFlavor} Your Forged Transponder masks the illicit stims in hold.`
          : borderFlavor,
      options: [
        {
          id: 'comply',
          label: 'Submit to Scan',
          description:
            hasIllegal && !maskedByTransponder
              ? 'Confiscates restricted cargo and issues a heavy fine.'
              : maskedByTransponder && hasIllegal
              ? 'Forged transponder falsifies manifest; patrol waves you through.'
              : 'Clean manifest clears inspection swiftly.',
          outcomeType: 'comply',
          riskText: hasIllegal && !maskedByTransponder ? 'High Fine' : 'Safe',
        },
        {
          id: 'bribe',
          label: `Offer Transit Expedite Fee (${bribeCost} cr)`,
          description: 'Bypass inspection quietly with a discreet dockside transfer.',
          outcomeType: 'bribe',
          costCredits: bribeCost,
          riskText: `Costs ${bribeCost} cr`,
        },
        {
          id: 'flee',
          label: 'Burn Thrusters',
          description: `Attempt to outrun patrol interceptors (Engine ${stats.enginePower}).`,
          outcomeType: 'flee',
          riskText: stats.enginePower >= 7 ? 'Favorable Odds' : 'Risky',
        },
        ...(hasIllegal
          ? [
              {
                id: 'jettison',
                label: 'Jettison Restricted Cargo',
                description: 'Dump illegal stims into deep space to evade confiscation and fines.',
                outcomeType: 'jettison' as const,
                riskText: 'Loss of Cargo',
              },
            ]
          : []),
      ],
    };
  }

  if (roll < 0.54) {
    const truceTriggered =
      (system.faction === 'syndicate' || system.security === 'Lawless') &&
      synPerks.corsairTruceChance > 0 &&
      rng.next() < synPerks.corsairTruceChance;
    const isSkirmishRaider = system.activeEvent?.type === 'Border Skirmish';
    const toll = truceTriggered
      ? 0
      : Math.max(250, Math.round(player.credits * 0.14));

    return {
      id: `enc_pirate_${day}`,
      title: isSkirmishRaider
        ? 'Border Skirmish Raider'
        : truceTriggered
        ? 'Corsair Contact (Syndicate Truce)'
        : 'Corsair Interdiction',
      kind: 'pirate',
      systemId: system.id,
      fromSystemId: fromSystem?.id,
      isBorderEncounter: border.isCrossBorder || isSkirmishRaider,
      description: truceTriggered
        ? `A Belt corsair wing intercepts your transponder near ${system.name}, recognizes your ${synPerks.tier} Syndicate standing, and signals safe passage.`
        : isSkirmishRaider
        ? `Opportunist gunships exploiting the border clash around ${system.name} move in to demand tribute.`
        : `An armed syndicate raider drops out of shadow near ${system.name}'s jump gate, demanding docking tribute.`,
      options: [
        ...(truceTriggered
          ? [
              {
                id: 'pay',
                label: 'Flash Syndicate Truce Code (0 cr)',
                description: 'Invoke your Belt Syndicate standing to clear the corridor peacefully.',
                outcomeType: 'pay' as const,
                costCredits: 0,
                riskText: 'Syndicate Perk',
              },
            ]
          : []),
        {
          id: 'fight',
          label: 'Return Fire',
          description: `Engage with onboard defense systems (Firepower ${stats.firepower}).`,
          outcomeType: 'fight',
          riskText: stats.firepower >= 7 ? 'Favorable' : 'Hull Risk',
        },
        {
          id: 'flee',
          label: 'Evasive Burn',
          description: `Divert power to engines and break lock (Engine ${stats.enginePower}).`,
          outcomeType: 'flee',
          riskText: stats.enginePower >= 7 ? 'High Escape' : 'Moderate Risk',
        },
        ...(!truceTriggered
          ? [
              {
                id: 'pay',
                label: `Pay Tribute (${toll.toLocaleString()} cr)`,
                description: 'Transfer credits to clear the corridor without hull damage.',
                outcomeType: 'pay' as const,
                costCredits: toll,
                riskText: 'Guaranteed Safe',
              },
            ]
          : []),
      ],
    };
  }

  if (roll < 0.78) {
    return {
      id: `enc_salvage_${day}`,
      title: 'Drifting Freighter Hulk',
      kind: 'salvage',
      systemId: system.id,
      description:
        'Long-range sensors pick up an abandoned cargo barge tumbling outside the primary lane with intact containers.',
      options: [
        {
          id: 'salvage',
          label: 'Send Salvage Drone',
          description: 'Recover loose fuel, credits, or refined alloys from the wreck.',
          outcomeType: 'salvage',
          riskText: 'Minor Radiation Risk',
        },
        {
          id: 'ignore',
          label: 'Maintain Course',
          description: 'Log the coordinates and proceed directly to station docking.',
          outcomeType: 'ignore',
          riskText: 'Safe',
        },
      ],
    };
  }

  return {
    id: `enc_distress_${day}`,
    title: 'Distress Beacon',
    kind: 'distress',
    systemId: system.id,
    description:
      'A civilian mining skiff reports reactor failure near the outer moon and requests emergency fuel transfer.',
    options: [
      {
        id: 'aid',
        label: 'Transfer 10 Fuel & Assist',
        description: 'Stabilize their reactor for faction standing and a modest reward.',
        outcomeType: 'aid',
        riskText: 'Costs 10 Fuel',
      },
      {
        id: 'ignore',
        label: 'Relay to System Control',
        description: 'Forward distress telemetry to local patrol and continue.',
        outcomeType: 'ignore',
        riskText: 'Safe',
      },
    ],
  };
}
