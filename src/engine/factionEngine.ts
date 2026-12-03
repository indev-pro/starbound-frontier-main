import { FACTIONS } from '../data/commodities';
import {
  FactionId,
  GalaxyState,
  PlayerState,
  StarSystem,
} from '../types/game';

export type StandingTierId =
  | 'Hostile'
  | 'Wary'
  | 'Neutral'
  | 'Favorable'
  | 'Trusted';

export const STANDING_THRESHOLDS = {
  hostile: -15,
  neutral: 0,
  favorable: 10,
  trusted: 30,
  max: 50,
  min: -50,
} as const;

export interface FactionPerkBullet {
  label: string;
  active: boolean;
  tierRequired: 'Favorable' | 'Trusted';
}

export interface FactionPerksSummary {
  factionId: FactionId;
  factionName: string;
  factionColor: string;
  rep: number;
  tier: StandingTierId;
  toneClass: string;
  nextTierLabel: StandingTierId | null;
  nextTierRep: number | null;
  progressPct: number;
  marketBuyMultiplier: number;
  marketSellMultiplier: number;
  tariffPct: number; // positive = surcharge, negative = rebate
  tariffLabel: string;
  fuelPriceMultiplier: number;
  repairPriceMultiplier: number;
  outfittingDiscount: number; // 0..0.12
  manufacturingFeeMultiplier: number;
  licenseDiscount: number;
  vaultBonusDailyRate: number;
  blackMarketFeeDiscount: number;
  bountyBonusMultiplier: number;
  salvageBonusMultiplier: number;
  customsPreCleared: boolean;
  scanReductionFactor: number; // 1 = normal, 0.5 = half, 0 = waived routine
  corsairTruceChance: number;
  extraGuildContracts: number;
  signatureTitle: string;
  signatureSummary: string;
  isSignatureActive: boolean;
  perkBullets: FactionPerkBullet[];
}

export function resolveStandingTier(rep: number): {
  tier: StandingTierId;
  toneClass: string;
} {
  if (rep >= STANDING_THRESHOLDS.trusted) {
    return { tier: 'Trusted', toneClass: 'text-emerald-400' };
  }
  if (rep >= STANDING_THRESHOLDS.favorable) {
    return { tier: 'Favorable', toneClass: 'text-emerald-300' };
  }
  if (rep >= STANDING_THRESHOLDS.neutral) {
    return { tier: 'Neutral', toneClass: 'text-zinc-300' };
  }
  if (rep >= STANDING_THRESHOLDS.hostile) {
    return { tier: 'Wary', toneClass: 'text-amber-400' };
  }
  return { tier: 'Hostile', toneClass: 'text-rose-400' };
}

function getStandingProgress(rep: number): {
  nextTierLabel: StandingTierId | null;
  nextTierRep: number | null;
  progressPct: number;
} {
  if (rep >= STANDING_THRESHOLDS.trusted) {
    return { nextTierLabel: null, nextTierRep: null, progressPct: 100 };
  }
  if (rep >= STANDING_THRESHOLDS.favorable) {
    const pct = Math.round(
      ((rep - STANDING_THRESHOLDS.favorable) /
        (STANDING_THRESHOLDS.trusted - STANDING_THRESHOLDS.favorable)) *
        100
    );
    return {
      nextTierLabel: 'Trusted',
      nextTierRep: STANDING_THRESHOLDS.trusted,
      progressPct: Math.max(0, Math.min(100, pct)),
    };
  }
  if (rep >= STANDING_THRESHOLDS.neutral) {
    const pct = Math.round(
      ((rep - STANDING_THRESHOLDS.neutral) /
        (STANDING_THRESHOLDS.favorable - STANDING_THRESHOLDS.neutral)) *
        100
    );
    return {
      nextTierLabel: 'Favorable',
      nextTierRep: STANDING_THRESHOLDS.favorable,
      progressPct: Math.max(0, Math.min(100, pct)),
    };
  }
  if (rep >= STANDING_THRESHOLDS.hostile) {
    const pct = Math.round(
      ((rep - STANDING_THRESHOLDS.hostile) /
        (STANDING_THRESHOLDS.neutral - STANDING_THRESHOLDS.hostile)) *
        100
    );
    return {
      nextTierLabel: 'Neutral',
      nextTierRep: STANDING_THRESHOLDS.neutral,
      progressPct: Math.max(0, Math.min(100, pct)),
    };
  }
  const pct = Math.round(
    ((rep - STANDING_THRESHOLDS.min) /
      (STANDING_THRESHOLDS.hostile - STANDING_THRESHOLDS.min)) *
      100
  );
  return {
    nextTierLabel: 'Wary',
    nextTierRep: STANDING_THRESHOLDS.hostile,
    progressPct: Math.max(0, Math.min(100, pct)),
  };
}

export function getFactionPerks(
  factionId: FactionId,
  rep: number
): FactionPerksSummary {
  const fac = FACTIONS[factionId];
  const { tier, toneClass } = resolveStandingTier(rep);
  const progress = getStandingProgress(rep);
  const isFavorable = tier === 'Favorable' || tier === 'Trusted';
  const isTrusted = tier === 'Trusted';

  // Base standing economic modifiers
  let marketBuyMultiplier = 1.0;
  let marketSellMultiplier = 1.0;
  let tariffPct = 0;
  let fuelPriceMultiplier = 1.0;
  let repairPriceMultiplier = 1.0;
  let outfittingDiscount = 0;
  let scanReductionFactor = 1.0;

  if (tier === 'Hostile') {
    marketBuyMultiplier = 1.1;
    marketSellMultiplier = 0.9;
    tariffPct = 10;
    fuelPriceMultiplier = 1.25;
    repairPriceMultiplier = 1.25;
    scanReductionFactor = 1.5;
  } else if (tier === 'Wary') {
    marketBuyMultiplier = 1.06;
    marketSellMultiplier = 0.94;
    tariffPct = 6;
    fuelPriceMultiplier = 1.15;
    repairPriceMultiplier = 1.15;
    scanReductionFactor = 1.25;
  } else if (tier === 'Favorable') {
    marketBuyMultiplier = 0.96;
    marketSellMultiplier = 1.04;
    tariffPct = -4;
    fuelPriceMultiplier = 0.9;
    repairPriceMultiplier = 0.9;
    outfittingDiscount = 0.05;
    scanReductionFactor = 0.5;
  } else if (tier === 'Trusted') {
    marketBuyMultiplier = 0.92;
    marketSellMultiplier = 1.08;
    tariffPct = -8;
    fuelPriceMultiplier = 0.8;
    repairPriceMultiplier = 0.8;
    outfittingDiscount = 0.12;
    scanReductionFactor = 0.25;
  }

  const tariffLabel =
    tariffPct > 0
      ? `+${tariffPct}% ${tier} Tariff`
      : tariffPct < 0
      ? `${tariffPct}% ${tier} Rebate`
      : '0% Standard Rate';

  // Faction-specific signature perks
  let manufacturingFeeMultiplier = 1.0;
  let licenseDiscount = 0;
  let vaultBonusDailyRate = 0;
  let blackMarketFeeDiscount = 0;
  let bountyBonusMultiplier = 1.0;
  let salvageBonusMultiplier = 1.0;
  let customsPreCleared = false;
  let corsairTruceChance = 0;
  let extraGuildContracts = 0;
  let signatureTitle = '';
  let signatureSummary = '';
  let perkBullets: FactionPerkBullet[] = [];

  switch (factionId) {
    case 'terran':
      bountyBonusMultiplier = isTrusted ? 1.2 : isFavorable ? 1.1 : 1.0;
      customsPreCleared = isTrusted;
      if (isTrusted) scanReductionFactor = 0;
      signatureTitle = 'Diplomatic Transponder & Patrol Bounty';
      signatureSummary = isTrusted
        ? 'Priority customs pre-clearance active (+20% combat bounty in Directorate space).'
        : isFavorable
        ? 'Customs scrutiny halved and +10% patrol/raider bounty payouts.'
        : 'Earn Favorable (+10) for reduced customs scans & +10% combat bounties.';
      perkBullets = [
        {
          label: '-4% Trade Rebate · -10% Drydock · +10% Bounties',
          active: isFavorable,
          tierRequired: 'Favorable',
        },
        {
          label: 'Customs Pre-Clearance · -8% Rebate · +20% Bounties',
          active: isTrusted,
          tierRequired: 'Trusted',
        },
      ];
      break;

    case 'guilds':
      licenseDiscount = isTrusted ? 0.25 : isFavorable ? 0.15 : 0;
      vaultBonusDailyRate = isTrusted ? 0.003 : isFavorable ? 0.0015 : 0;
      extraGuildContracts = isFavorable ? 1 : 0;
      signatureTitle = 'Guild Charter Dividend';
      signatureSummary = isTrusted
        ? '-25% Guild License fees, +0.3%/day Savings Vault yield, +1 Trade Hub charter.'
        : isFavorable
        ? '-15% Guild License fees, +0.15%/day Vault yield, +1 Trade Hub charter.'
        : 'Earn Favorable (+10) for license discounts and Savings Vault yield boosts.';
      perkBullets = [
        {
          label: '-15% License Fees · +0.15%/d Vault · +1 Board Charter',
          active: isFavorable,
          tierRequired: 'Favorable',
        },
        {
          label: '-25% License Fees · +0.30%/d Vault · -8% Trade Rebate',
          active: isTrusted,
          tierRequired: 'Trusted',
        },
      ];
      break;

    case 'concord':
      manufacturingFeeMultiplier = isTrusted ? 0.65 : isFavorable ? 0.8 : 1.0;
      signatureTitle = 'Subspace Fabrication Grant';
      signatureSummary = isTrusted
        ? '-35% fabrication bay processing fees & -12% Concord outfitting.'
        : isFavorable
        ? '-20% fabrication bay processing fees & -5% Concord outfitting.'
        : 'Earn Favorable (+10) to slash station manufacturing fees in Concord labs.';
      perkBullets = [
        {
          label: '-20% Fabrication Fees · -4% Trade Rebate · -5% Outfitting',
          active: isFavorable,
          tierRequired: 'Favorable',
        },
        {
          label: '-35% Fabrication Fees · -8% Trade Rebate · -12% Outfitting',
          active: isTrusted,
          tierRequired: 'Trusted',
        },
      ];
      break;

    case 'syndicate':
      blackMarketFeeDiscount = isTrusted ? 0.25 : isFavorable ? 0.15 : 0;
      corsairTruceChance = isTrusted ? 0.8 : isFavorable ? 0.45 : 0;
      signatureTitle = 'Shadow Ledger & Corsair Truce';
      signatureSummary = isTrusted
        ? '-25% transponder/amnesty costs & 80% chance Syndicate raiders stand down.'
        : isFavorable
        ? '-15% underworld service fees & 45% chance raiders waive tolls.'
        : 'Earn Favorable (+10) for Syndicate broker discounts & raider truces.';
      perkBullets = [
        {
          label: '-15% Underworld Fees · 45% Corsair Toll Waiver',
          active: isFavorable,
          tierRequired: 'Favorable',
        },
        {
          label: '-25% Underworld Fees · 80% Corsair Stand-Down',
          active: isTrusted,
          tierRequired: 'Trusted',
        },
      ];
      break;

    case 'independent':
      if (isTrusted) {
        fuelPriceMultiplier = Math.min(fuelPriceMultiplier, 0.7);
      } else if (isFavorable) {
        fuelPriceMultiplier = Math.min(fuelPriceMultiplier, 0.8);
      }
      salvageBonusMultiplier = isTrusted ? 1.25 : isFavorable ? 1.15 : 1.0;
      signatureTitle = 'Freeport Fuel & Salvage Charter';
      signatureSummary = isTrusted
        ? '-30% fueling costs at Independent pads & +25% derelict salvage recovery.'
        : isFavorable
        ? '-20% fueling costs at Independent pads & +15% derelict salvage recovery.'
        : 'Earn Favorable (+10) for deep freeport fuel savings & salvage bonuses.';
      perkBullets = [
        {
          label: '-20% Fuel Pads · +15% Salvage · -4% Trade Rebate',
          active: isFavorable,
          tierRequired: 'Favorable',
        },
        {
          label: '-30% Fuel Pads · +25% Salvage · -8% Trade Rebate',
          active: isTrusted,
          tierRequired: 'Trusted',
        },
      ];
      break;
  }

  return {
    factionId,
    factionName: fac.name,
    factionColor: fac.color,
    rep,
    tier,
    toneClass,
    nextTierLabel: progress.nextTierLabel,
    nextTierRep: progress.nextTierRep,
    progressPct: progress.progressPct,
    marketBuyMultiplier,
    marketSellMultiplier,
    tariffPct,
    tariffLabel,
    fuelPriceMultiplier,
    repairPriceMultiplier,
    outfittingDiscount,
    manufacturingFeeMultiplier,
    licenseDiscount,
    vaultBonusDailyRate,
    blackMarketFeeDiscount,
    bountyBonusMultiplier,
    salvageBonusMultiplier,
    customsPreCleared,
    scanReductionFactor,
    corsairTruceChance,
    extraGuildContracts,
    signatureTitle,
    signatureSummary,
    isSignatureActive: isFavorable,
    perkBullets,
  };
}

export function getAdjustedBuyPrice(
  baseMarketPrice: number,
  perks: FactionPerksSummary
): number {
  return Math.max(6, Math.round(baseMarketPrice * perks.marketBuyMultiplier));
}

export function getAdjustedSellPrice(
  baseMarketPrice: number,
  perks: FactionPerksSummary
): number {
  return Math.max(6, Math.round(baseMarketPrice * perks.marketSellMultiplier));
}

export function getAdjustedFuelUnitCost(
  system: StarSystem,
  perks: FactionPerksSummary
): number {
  const base = system.economy === 'Refinery' ? 3 : 5;
  return Math.max(2, Math.round(base * perks.fuelPriceMultiplier));
}

export function getAdjustedRepairUnitCost(perks: FactionPerksSummary): number {
  const base = 8;
  return Math.max(5, Math.round(base * perks.repairPriceMultiplier));
}

export function getAdjustedModuleCost(
  baseCost: number,
  perks: FactionPerksSummary
): number {
  return Math.max(100, Math.round(baseCost * (1 - perks.outfittingDiscount)));
}

export function getAdjustedHullNetCost(
  hullBaseCost: number,
  tradeInValue: number,
  perks: FactionPerksSummary
): number {
  const discountedPrice = Math.round(
    hullBaseCost * (1 - perks.outfittingDiscount)
  );
  return Math.max(0, discountedPrice - tradeInValue);
}

export function getAdjustedProcessingFee(
  baseFee: number,
  perks: FactionPerksSummary
): number {
  return Math.max(10, Math.round(baseFee * perks.manufacturingFeeMultiplier));
}

export function getAdjustedLicenseFee(
  baseFee: number,
  guildsRep: number
): number {
  const guildPerks = getFactionPerks('guilds', guildsRep);
  return Math.max(500, Math.round(baseFee * (1 - guildPerks.licenseDiscount)));
}

export function getAdjustedBlackMarketCost(
  baseCost: number,
  syndicateRep: number
): number {
  const synPerks = getFactionPerks('syndicate', syndicateRep);
  return Math.max(
    400,
    Math.round(baseCost * (1 - synPerks.blackMarketFeeDiscount))
  );
}

export function isFrontierBorderSystem(
  system: StarSystem,
  systems: Record<string, StarSystem>
): boolean {
  for (const nId of system.neighbors) {
    const neighbor = systems[nId];
    if (neighbor && neighbor.faction !== system.faction) {
      return true;
    }
  }
  return false;
}

export function getNeighboringFactions(
  system: StarSystem,
  systems: Record<string, StarSystem>
): FactionId[] {
  const set = new Set<FactionId>();
  for (const nId of system.neighbors) {
    const neighbor = systems[nId];
    if (neighbor && neighbor.faction !== system.faction) {
      set.add(neighbor.faction);
    }
  }
  return Array.from(set);
}

export interface BorderTransition {
  isCrossBorder: boolean;
  isEnteringBorder: boolean;
  isContestedLane: boolean;
  fromFaction: FactionId;
  toFaction: FactionId;
}

export function getBorderTransition(
  fromSys: StarSystem | undefined,
  toSys: StarSystem,
  systems: Record<string, StarSystem>
): BorderTransition {
  const fromFaction = fromSys?.faction ?? toSys.faction;
  const isCrossBorder = Boolean(fromSys && fromSys.faction !== toSys.faction);
  const isEnteringBorder = isFrontierBorderSystem(toSys, systems);
  const isContestedLane =
    isCrossBorder ||
    toSys.security === 'Contested' ||
    fromSys?.security === 'Contested';

  return {
    isCrossBorder,
    isEnteringBorder,
    isContestedLane,
    fromFaction,
    toFaction: toSys.faction,
  };
}

export function getFactionDiplomaticRipple(
  factionId: FactionId,
  delta: number
): Partial<Record<FactionId, number>> {
  // Only apply gentle diplomatic ripples on meaningful standing changes (|delta| >= 4)
  if (Math.abs(delta) < 4) return {};
  const sign = delta > 0 ? 1 : -1;

  switch (factionId) {
    case 'terran':
      return delta < 0
        ? { concord: -1, syndicate: 1 }
        : { concord: 1 * sign };
    case 'concord':
      return delta > 0 ? { terran: 1 } : { terran: -1 };
    case 'syndicate':
      return delta > 0 ? { terran: -1 } : {};
    case 'guilds':
      return delta > 0 ? { independent: 1 } : {};
    case 'independent':
      return delta > 0 ? { guilds: 1 } : {};
    default:
      return {};
  }
}

export function applyReputationChange(
  reputation: Record<FactionId, number>,
  factionId: FactionId,
  delta: number,
  includeRipple = true
): {
  nextReputation: Record<FactionId, number>;
  appliedRipples: { factionId: FactionId; delta: number }[];
} {
  const nextReputation: Record<FactionId, number> = { ...reputation };
  nextReputation[factionId] = Math.max(
    STANDING_THRESHOLDS.min,
    Math.min(STANDING_THRESHOLDS.max, (nextReputation[factionId] ?? 0) + delta)
  );

  const appliedRipples: { factionId: FactionId; delta: number }[] = [];
  if (includeRipple) {
    const ripples = getFactionDiplomaticRipple(factionId, delta);
    for (const [fidKey, rDelta] of Object.entries(ripples)) {
      const fid = fidKey as FactionId;
      if (!rDelta) continue;
      nextReputation[fid] = Math.max(
        STANDING_THRESHOLDS.min,
        Math.min(STANDING_THRESHOLDS.max, (nextReputation[fid] ?? 0) + rDelta)
      );
      appliedRipples.push({ factionId: fid, delta: rDelta });
    }
  }

  return { nextReputation, appliedRipples };
}

export interface FactionTerritorySummary {
  factionId: FactionId;
  totalSystems: number;
  highSec: number;
  contested: number;
  lawless: number;
  borderNodes: number;
}

export function getFactionTerritoryStats(
  galaxy: GalaxyState
): Record<FactionId, FactionTerritorySummary> {
  const stats: Record<FactionId, FactionTerritorySummary> = {
    terran: { factionId: 'terran', totalSystems: 0, highSec: 0, contested: 0, lawless: 0, borderNodes: 0 },
    guilds: { factionId: 'guilds', totalSystems: 0, highSec: 0, contested: 0, lawless: 0, borderNodes: 0 },
    concord: { factionId: 'concord', totalSystems: 0, highSec: 0, contested: 0, lawless: 0, borderNodes: 0 },
    syndicate: { factionId: 'syndicate', totalSystems: 0, highSec: 0, contested: 0, lawless: 0, borderNodes: 0 },
    independent: { factionId: 'independent', totalSystems: 0, highSec: 0, contested: 0, lawless: 0, borderNodes: 0 },
  };

  for (const id of galaxy.systemOrder) {
    const sys = galaxy.systems[id];
    if (!sys) continue;
    const entry = stats[sys.faction];
    if (!entry) continue;
    entry.totalSystems += 1;
    if (sys.security === 'High Security') entry.highSec += 1;
    else if (sys.security === 'Contested') entry.contested += 1;
    else entry.lawless += 1;
    if (isFrontierBorderSystem(sys, galaxy.systems)) {
      entry.borderNodes += 1;
    }
  }

  return stats;
}

export function getSyndicateTruceAvailable(
  system: StarSystem,
  player: PlayerState
): boolean {
  if (system.faction !== 'syndicate' && system.security !== 'Lawless') return false;
  const perks = getFactionPerks('syndicate', player.reputation.syndicate ?? 0);
  return perks.corsairTruceChance > 0;
}
