import React, { useMemo, useState } from 'react';
import {
  Anchor,
  Wrench,
  ClipboardList,
  Dices,
  Store,
  AlertTriangle,
  ShieldAlert,
  Navigation,
  Fuel,
  Shield,
  Package,
  Coins,
  Compass,
  Landmark,
  Skull,
} from 'lucide-react';
import { FACTIONS, SPECTRAL_COLORS } from '../data/commodities';
import {
  canDockAtSystem,
  ComputedShipStats,
  isBankAvailableAtSystem,
  isBlackMarketAvailableAtSystem,
} from '../engine/economyEngine';
import {
  getAdjustedFuelUnitCost,
  getAdjustedRepairUnitCost,
  getFactionPerks,
  isFrontierBorderSystem,
} from '../engine/factionEngine';
import { generateSystemLandingInfo } from '../engine/galaxyGenerator';
import { SeededRNG } from '../engine/prng';
import {
  Contract,
  GalaxyState,
  JobLicense,
  LandingTab,
  PlayerState,
  StarSystem,
} from '../types/game';
import { formatGameDateWithDay } from '../utils/date';
import { soundFX } from '../utils/sound';
import { ShipyardPanel } from './ShipyardPanel';
import { ContractsPanel } from './ContractsPanel';
import { CasinoPanel } from './CasinoPanel';
import { BankPanel } from './BankPanel';
import { BlackMarketPanel } from './BlackMarketPanel';
import spaceportConcourseBg from '../assets/images/spaceport_concourse_1796188002122.jpg';

interface SystemLandingModalProps {
  galaxy: GalaxyState;
  player: PlayerState;
  shipStats: ComputedShipStats;
  system: StarSystem;
  activeSubTab: LandingTab;
  onSelectSubTab: (tab: LandingTab) => void;
  onDepart: () => void;
  onOpenMarket: () => void;
  onPlotSystem: (systemId: string) => void;
  // Shipyard
  onRefuel: (amount: number, cost: number) => void;
  onRepair: (amount: number, cost: number) => void;
  onBuyUpgrade: (upgradeId: string) => void;
  onBuyShip: (shipClassId: string, transferUpgradeIds: string[], customName?: string) => void;
  // Contracts
  onAcceptContract: (contract: Contract) => void;
  onCompleteContract: (contractId: string) => void;
  onBuyLicense: (license: JobLicense) => void;
  // Casino
  onCasinoDelta: (deltaCredits: number, summary: string) => void;
  // Bank
  onTakeLoan: (amount: number, repayment: number) => void;
  onRepayDebt: (amount: number) => void;
  onBankDeposit: (amount: number) => void;
  onBankWithdraw: (amount: number) => void;
  // Black Market & Syndicate
  onBuyCommodity: (commodityId: string, quantity: number) => void;
  onSellCommodity: (commodityId: string, quantity: number) => void;
  onTakeSyndicateLoan: (amount: number, repayment: number) => void;
  onRepaySyndicateDebt: (amount: number) => void;
  onBuyTransponder: (cost: number) => void;
  onClearLocalStanding: (cost: number) => void;
  // Hostile Port Bribe
  onPayHarborBribe: (systemId: string, cost: number) => void;
  // Blockade
  onChallengeBlockade?: () => void;
}

export const SystemLandingModal: React.FC<SystemLandingModalProps> = ({
  galaxy,
  player,
  shipStats,
  system,
  activeSubTab,
  onSelectSubTab,
  onDepart,
  onOpenMarket,
  onPlotSystem,
  onRefuel,
  onRepair,
  onBuyUpgrade,
  onBuyShip,
  onAcceptContract,
  onCompleteContract,
  onBuyLicense,
  onCasinoDelta,
  onTakeLoan,
  onRepayDebt,
  onBankDeposit,
  onBankWithdraw,
  onBuyCommodity,
  onSellCommodity,
  onTakeSyndicateLoan,
  onRepaySyndicateDebt,
  onBuyTransponder,
  onClearLocalStanding,
  onPayHarborBribe,
  onChallengeBlockade,
}) => {
  const [concourseBgFailed, setConcourseBgFailed] = useState(false);
  const faction = FACTIONS[system.faction];
  const spectral = SPECTRAL_COLORS[system.spectralClass];
  const isBlockaded = system.activeEvent?.type === 'Pirate Blockade';
  const dockAccess = canDockAtSystem(system, player, galaxy.day);
  const bankAvailable = isBankAvailableAtSystem(system);
  const blackMarketAccess = isBlackMarketAvailableAtSystem(system, player);
  const resolvedSubTab: LandingTab =
    activeSubTab === 'BANK' && !bankAvailable
      ? 'OVERVIEW'
      : activeSubTab === 'BLACK_MARKET' && !blackMarketAccess.available
      ? 'OVERVIEW'
      : activeSubTab;

  // Ensure even legacy saved games receive randomized per-seed system info
  const resolvedLanding = useMemo(() => {
    if (system.description && system.portSpecs) {
      return {
        description: system.description,
        portSpecs: system.portSpecs,
      };
    }
    const rng = new SeededRNG(`${galaxy.seed}_${system.id}_landing`);
    return generateSystemLandingInfo(
      rng,
      system.name,
      system.economy,
      system.faction,
      system.security,
      system.techLevel,
      system.hasShipyard
    );
  }, [galaxy.seed, system]);

  const activeContracts = player.activeContracts.filter((c) => c.status === 'Active');
  const completableHereCount = activeContracts.filter(
    (c) => c.destinationSystemId === system.id
  ).length;
  const availableBoardCount = (galaxy.availableContracts[system.id] ?? []).length;

  const localPerks = getFactionPerks(
    system.faction,
    player.reputation[system.faction] ?? 0
  );
  const isBorderNode = isFrontierBorderSystem(system, galaxy.systems);

  const fuelNeeded = Math.max(0, shipStats.maxFuel - player.ship.fuel);
  const fuelPrice = getAdjustedFuelUnitCost(system, localPerks);
  const quickRefuelUnits = Math.min(fuelNeeded, Math.floor(player.credits / fuelPrice));

  const hullDamage = Math.max(0, shipStats.maxHull - player.ship.hull);
  const repairUnitCost = getAdjustedRepairUnitCost(localPerks);
  const quickRepairPts = Math.min(
    hullDamage,
    Math.floor(player.credits / repairUnitCost)
  );

  if (!dockAccess.allowed) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${system.name} Docking Denied`}
        className="absolute inset-0 z-40 bg-[#0B0B0C]/42 backdrop-blur-md flex items-center justify-center p-4 sm:p-6"
      >
        <div className="w-full max-w-lg bg-[#171719]/88 backdrop-blur-md border border-rose-500/50 rounded-xl p-6 space-y-5 shadow-2xl">
          <div className="flex items-start gap-3 border-b border-[#26262A] pb-4">
            <div className="p-2.5 rounded-lg bg-[#111113] border border-[#26262A] shrink-0">
              <ShieldAlert className="w-5 h-5 text-rose-400" />
            </div>
            <div>
              <div className="text-xs font-medium text-rose-400">
                {faction.name} · Standing {dockAccess.rep} (Hostile)
              </div>
              <h2
                className="text-xl font-bold text-zinc-50 mt-0.5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Docking Clearance Denied
              </h2>
            </div>
          </div>

          <p className="text-sm text-zinc-300 leading-relaxed">
            Harbor Control at <span className="font-semibold text-zinc-100">{system.name}</span> has locked docking clamps against{' '}
            <span className="font-semibold text-zinc-100">{player.ship.customName}</span> due to your Hostile standing with {faction.name}.
            Settle a harbor clearance bribe to unlock port services for 5 days, or depart to friendly space.
          </p>

          <div className="p-3.5 rounded-lg bg-[#111113] border border-[#26262A] flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="text-zinc-400 font-sans">Harbor Clearance Bribe (5d Pass)</span>
            <span className="text-amber-400 font-semibold">
              {dockAccess.bribeCost.toLocaleString()} cr
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={player.credits < dockAccess.bribeCost}
              onClick={() => {
                soundFX.playTrade();
                onPayHarborBribe(system.id, dockAccess.bribeCost);
              }}
              className="px-4 py-2.5 text-xs font-semibold rounded-lg bg-amber-400 text-zinc-950 hover:bg-amber-300 disabled:bg-[#111113] disabled:text-zinc-500 disabled:cursor-not-allowed transition-colors"
            >
              {player.credits < dockAccess.bribeCost
                ? `Need ${dockAccess.bribeCost.toLocaleString()} cr`
                : `Pay Bribe (${dockAccess.bribeCost.toLocaleString()} cr)`}
            </button>
            <button
              type="button"
              onClick={() => {
                soundFX.playClick();
                onDepart();
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#111113] border border-[#26262A] hover:border-[#34343A] text-zinc-100 hover:bg-[#171719] transition-colors"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Depart to Galaxy Map</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${system.name} Spaceport`}
      className="absolute inset-0 z-40 bg-[#0B0B0C]/42 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 lg:p-8"
    >
      <div className="w-full max-w-[1240px] h-full max-h-[820px] bg-[#171719]/78 backdrop-blur-md border border-[#34343A]/85 rounded-xl overflow-hidden flex flex-col shadow-2xl">


        {/* Body Content */}
        {resolvedSubTab === 'OVERVIEW' && (
          <div className="relative flex-1 min-h-0 overflow-hidden p-4 lg:p-6 flex flex-col">
            {!concourseBgFailed && (
              <div className="absolute inset-0 z-0 pointer-events-none">
                <img
                  src={spaceportConcourseBg}
                  alt={`${system.name} spaceport concourse`}
                  referrerPolicy="no-referrer"
                  onError={() => setConcourseBgFailed(true)}
                  className="w-full h-full object-cover object-center opacity-75"
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(11,11,12,0.68) 0%, rgba(11,11,12,0.52) 48%, rgba(11,11,12,0.8) 100%)',
                  }}
                />
              </div>
            )}
            <div className="relative z-10 max-w-[1260px] w-full mx-auto flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-5">
              {/* Left Column: System Landscape Banner, Randomized Info & Port Telemetry */}
              <div className="lg:col-span-7 min-h-0 overflow-y-auto pr-1 space-y-4">
                {/* Atmospheric Spaceport Vista Card */}
                <div className="relative rounded-xl border border-[#26262A] bg-[#171719]/76 backdrop-blur-md overflow-hidden">
                  {/*
                    DEVELOPER EXAMPLE: Custom System Landing Image
                    Assign `system.imagePath` on any StarSystem (or replace with a static
                    asset like `/src/assets/images/title_starport_vista_1795566691927.jpg`)
                    and uncomment the block below to display a custom Endless Sky-style vista:

                    <img
                      src={system.imagePath || '/src/assets/images/title_starport_vista_1795566691927.jpg'}
                      alt={`${system.name} orbital starport`}
                      referrerPolicy="no-referrer"
                      className="w-full h-48 object-cover opacity-80"
                    />
                  */}
                  {system.imagePath ? (
                    <img
                      src={system.imagePath}
                      alt={`${system.name} orbital starport`}
                      referrerPolicy="no-referrer"
                      className="w-full h-48 object-cover opacity-85"
                    />
                  ) : (
                    <div className="relative h-44 w-full bg-[#0B0B0C]/55 overflow-hidden flex items-end p-5">
                      {/* Procedural Orbital Star & Horizon Backdrop */}
                      <div
                        className="absolute -right-12 -top-12 w-72 h-72 rounded-full pointer-events-none opacity-65 blur-2xl"
                        style={{
                          background: `radial-gradient(circle, ${spectral.core} 0%, ${spectral.glow} 48%, transparent 72%)`,
                        }}
                      />
                      <div
                        className="absolute right-12 top-8 w-16 h-16 rounded-full pointer-events-none"
                        style={{
                          background: `radial-gradient(circle at 35% 35%, #FFFFFF 0%, ${spectral.core} 45%, ${spectral.glow} 100%)`,
                          boxShadow: `0 0 36px ${spectral.glow}`,
                        }}
                      />
                      <div
                        className="absolute inset-x-0 bottom-0 h-20 pointer-events-none"
                        style={{
                          background:
                            'linear-gradient(to top, #171719 0%, rgba(23,23,25,0.65) 55%, transparent 100%)',
                        }}
                      />
                      <div className="relative z-10 flex flex-wrap items-end justify-between gap-3 w-full">
                        <div>
                          <div className="text-xs font-mono text-zinc-400">
                            {resolvedLanding.portSpecs.dockingBay} · Class {system.spectralClass} Star
                          </div>
                          <div
                            className="text-2xl font-bold text-zinc-50 mt-0.5"
                            style={{ fontFamily: 'var(--font-display)' }}
                          >
                            {resolvedLanding.portSpecs.worldType}
                          </div>
                        </div>
                        <div className="text-xs font-mono tabular-nums text-zinc-400">
                          {formatGameDateWithDay(galaxy.day)}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Randomized Per-Game System Description */}
                  <div className="p-5 space-y-4 border-t border-[#26262A]/80">
                    <p className="text-sm text-zinc-300 leading-relaxed">
                      {resolvedLanding.description}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#26262A]/80 text-xs">
                      <div className="p-3 rounded-lg bg-[#111113]/72 border border-[#26262A]/90">
                        <div className="text-zinc-500">Port Authority</div>
                        <div className="text-zinc-100 font-medium mt-0.5">
                          {resolvedLanding.portSpecs.governance}
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-[#111113]/72 border border-[#26262A]/90">
                        <div className="text-zinc-500">Population &amp; Infrastructure</div>
                        <div className="text-zinc-100 font-mono tabular-nums mt-0.5">
                          {system.population}M residents ·{' '}
                          {system.hasShipyard ? 'Full Drydock' : 'Fuel Pad Only'}
                        </div>
                      </div>
                      <div className="sm:col-span-2 p-3 rounded-lg bg-[#111113]/72 border border-[#26262A]/90">
                        <div className="text-zinc-500">Harbor Control Advisory</div>
                        <div className="text-zinc-200 mt-0.5">
                          {resolvedLanding.portSpecs.localAdvisory}
                        </div>
                      </div>
                      <div className="sm:col-span-2 p-3 rounded-lg bg-[#111113]/72 border border-[#26262A]/90 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-zinc-500">
                            Faction Standing &amp; Territory Perks
                            {isBorderNode ? ' · Frontier Border Node' : ''}
                          </span>
                          <span className={`font-mono tabular-nums font-medium ${localPerks.toneClass}`}>
                            {localPerks.tier} ({localPerks.rep > 0 ? `+${localPerks.rep}` : localPerks.rep}) · {localPerks.tariffLabel}
                          </span>
                        </div>
                        <div className="text-zinc-200">
                          <span className="font-medium text-amber-300">
                            {localPerks.signatureTitle}:
                          </span>{' '}
                          <span className="text-zinc-400">{localPerks.signatureSummary}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Active Event / Pirate Blockade Alert */}
                {system.activeEvent && (
                  <div
                    className={`rounded-xl border p-4 space-y-1.5 ${
                      isBlockaded
                        ? 'bg-[#171719] border-rose-500/50'
                        : 'bg-[#171719] border-amber-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
                          isBlockaded ? 'text-rose-300' : 'text-amber-400'
                        }`}
                      >
                        {isBlockaded ? (
                          <ShieldAlert className="w-4 h-4" />
                        ) : (
                          <AlertTriangle className="w-4 h-4" />
                        )}
                        <span>
                          {isBlockaded
                            ? 'Pirate Blockade — Market Shutdown'
                            : system.activeEvent.type}
                        </span>
                      </span>
                      <span className="text-xs font-mono tabular-nums text-zinc-400">
                        {system.activeEvent.daysRemaining}d remaining
                      </span>
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed">
                      {system.activeEvent.description}
                    </p>
                    {isBlockaded && onChallengeBlockade && (
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={onChallengeBlockade}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-500/20 border border-rose-400/60 text-rose-200 hover:bg-rose-500/30 transition-colors"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>Engage Blockade Raiders</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right Column: Vessel Readiness & Spaceport Services */}
              <div className="lg:col-span-5 flex flex-col min-h-0 gap-4">
                {/* Docked Ship Quick Summary + Instant Maintenance */}
                <div className="shrink-0 bg-[#171719]/76 backdrop-blur-md border border-[#26262A] rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs text-zinc-400">Docked Vessel</div>
                      <div className="text-sm font-semibold text-zinc-100">
                        {player.ship.customName} ({shipStats.shipClassName})
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-xs text-zinc-400 inline-flex items-center gap-1">
                        <Coins className="w-3 h-3 text-amber-400" />
                        Credits
                      </div>
                      <div className="text-sm font-semibold text-amber-400">
                        {player.credits.toLocaleString()} cr
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-xs font-mono tabular-nums pt-2 border-t border-[#26262A]/80">
                    <div>
                      <div className="text-zinc-500 font-sans inline-flex items-center gap-1">
                        <Fuel className="w-3 h-3 text-sky-400" />
                        Fuel
                      </div>
                      <div className="text-zinc-100 mt-0.5">
                        {player.ship.fuel}/{shipStats.maxFuel}
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-500 font-sans inline-flex items-center gap-1">
                        <Shield className="w-3 h-3 text-emerald-400" />
                        Hull
                      </div>
                      <div className="text-zinc-100 mt-0.5">
                        {player.ship.hull}/{shipStats.maxHull}
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-500 font-sans inline-flex items-center gap-1">
                        <Shield className="w-3 h-3 text-cyan-400" />
                        Shields
                      </div>
                      <div className="text-cyan-300 mt-0.5">
                        {shipStats.maxShields}
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-500 font-sans inline-flex items-center gap-1">
                        <Package className="w-3 h-3 text-zinc-400" />
                        Cargo
                      </div>
                      <div className="text-zinc-100 mt-0.5">
                        {shipStats.cargoUsed}/{shipStats.cargoCapacity}t
                      </div>
                    </div>
                  </div>

                  {(fuelNeeded > 0 || hullDamage > 0) && (
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#26262A]/80">
                      <button
                        type="button"
                        disabled={fuelNeeded === 0 || quickRefuelUnits === 0}
                        onClick={() => {
                          soundFX.playTrade();
                          onRefuel(quickRefuelUnits, quickRefuelUnits * fuelPrice);
                        }}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#111113] border border-[#26262A] hover:border-[#34343A] text-zinc-100 hover:bg-[#171719] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        {fuelNeeded === 0
                          ? 'Fuel Full'
                          : `Refuel +${quickRefuelUnits} (${(
                              quickRefuelUnits * fuelPrice
                            ).toLocaleString()} cr)`}
                      </button>
                      <button
                        type="button"
                        disabled={hullDamage === 0 || quickRepairPts === 0}
                        onClick={() => {
                          soundFX.playTrade();
                          onRepair(quickRepairPts, quickRepairPts * repairUnitCost);
                        }}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#111113] border border-[#26262A] hover:border-[#34343A] text-zinc-100 hover:bg-[#171719] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        {hullDamage === 0
                          ? 'Hull Intact'
                          : `Repair +${quickRepairPts} (${(
                              quickRepairPts * repairUnitCost
                            ).toLocaleString()} cr)`}
                      </button>
                    </div>
                  )}
                </div>

                {/* Spaceport Facilities Scroll Box */}
                <div className="flex-1 min-h-0 flex flex-col gap-2">
                  <div className="shrink-0 text-xs font-medium text-zinc-400">
                    Spaceport Facilities
                  </div>

                  <div className="flex-1 min-h-0 bg-[#171719] border border-[#26262A] rounded-xl p-2.5 flex flex-col">
                    <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-2">
                      <button
                        type="button"
                        disabled={isBlockaded}
                        onClick={() => {
                          soundFX.playClick();
                          onOpenMarket();
                        }}
                        className="w-full text-left p-3.5 rounded-lg bg-[#111113] border border-[#26262A] hover:border-amber-400/60 hover:bg-[#171719] disabled:bg-[#111113] disabled:border-[#26262A]/70 disabled:hover:border-[#26262A]/70 disabled:cursor-not-allowed transition-colors flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3">
                          <Store
                            className={`w-5 h-5 shrink-0 ${
                              isBlockaded ? 'text-rose-400' : 'text-amber-400'
                            }`}
                          />
                          <div>
                            <div
                              className={`text-sm font-semibold ${
                                isBlockaded ? 'text-zinc-400' : 'text-zinc-100'
                              }`}
                            >
                              {isBlockaded
                                ? 'Commodity Exchange (Closed)'
                                : 'Commodity Exchange & Fabrication'}
                            </div>
                            <div
                              className={`text-xs mt-0.5 ${
                                isBlockaded ? 'text-zinc-500' : 'text-zinc-400'
                              }`}
                            >
                              {isBlockaded
                                ? `Shut down during Pirate Blockade (${system.activeEvent?.daysRemaining}d left)`
                                : 'Trade 18 commodities or commission station manufacturing'}
                            </div>
                          </div>
                        </div>
                        <span className="text-xs font-mono text-zinc-400 shrink-0">
                          {isBlockaded ? 'Locked' : 'Open'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          soundFX.playClick();
                          onSelectSubTab('SHIPYARD');
                        }}
                        className="w-full text-left p-3.5 rounded-lg bg-[#111113] border border-[#26262A] hover:border-amber-400/60 hover:bg-[#171719] transition-colors flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3">
                          <Wrench className="w-5 h-5 text-sky-400 shrink-0" />
                          <div>
                            <div className="text-sm font-semibold text-zinc-100">
                              Shipyard &amp; Outfitting
                            </div>
                            <div className="text-xs text-zinc-400 mt-0.5">
                              {system.hasShipyard
                                ? 'Refuel, repair, install modules, or trade in your hull'
                                : 'Basic refueling and hull repair pad available'}
                            </div>
                          </div>
                        </div>
                        <span className="text-xs font-mono text-zinc-400 shrink-0">
                          {system.hasShipyard ? 'Drydock' : 'Pad'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          soundFX.playClick();
                          onSelectSubTab('CONTRACTS');
                        }}
                        className="w-full text-left p-3.5 rounded-lg bg-[#111113] border border-[#26262A] hover:border-amber-400/60 hover:bg-[#171719] transition-colors flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3">
                          <ClipboardList className="w-5 h-5 text-emerald-400 shrink-0" />
                          <div>
                            <div className="text-sm font-semibold text-zinc-100">
                              Job Board &amp; Guild Licenses
                            </div>
                            <div className="text-xs text-zinc-400 mt-0.5">
                              {completableHereCount > 0
                                ? `${completableHereCount} charter(s) ready to turn in here`
                                : `${availableBoardCount} local dispatches · ${activeContracts.length}/4 active`}
                            </div>
                          </div>
                        </div>
                        <span className="text-xs font-mono text-amber-400 tabular-nums shrink-0">
                          {completableHereCount > 0 ? 'Turn In' : `${availableBoardCount} Jobs`}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          soundFX.playClick();
                          onSelectSubTab('CASINO');
                        }}
                        className="w-full text-left p-3.5 rounded-lg bg-[#111113] border border-[#26262A] hover:border-amber-400/60 hover:bg-[#171719] transition-colors flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3">
                          <Dices className="w-5 h-5 text-amber-400 shrink-0" />
                          <div>
                            <div className="text-sm font-semibold text-zinc-100">
                              Starport Casino Lounge
                            </div>
                            <div className="text-xs text-zinc-400 mt-0.5">
                              Nebula Dice, Blackjack 21, Void Spinner, Cosmic Poker &amp; Scratch Lotto
                            </div>
                          </div>
                        </div>
                        <span className="text-xs font-mono text-zinc-400 shrink-0">
                          Enter
                        </span>
                      </button>

                      {bankAvailable ? (
                        <button
                          type="button"
                          onClick={() => {
                            soundFX.playClick();
                            onSelectSubTab('BANK');
                          }}
                          className="w-full text-left p-3.5 rounded-lg bg-[#111113] border border-[#26262A] hover:border-amber-400/60 hover:bg-[#171719] transition-colors flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3">
                            <Landmark className="w-5 h-5 text-amber-400 shrink-0" />
                            <div>
                              <div className="text-sm font-semibold text-zinc-100">
                                Savings Vault &amp; Banking
                              </div>
                              <div className="text-xs text-zinc-400 mt-0.5">
                                Deposit for daily interest, withdraw funds, or manage credit lines
                              </div>
                            </div>
                          </div>
                          <span className="text-xs font-mono text-amber-400 shrink-0">
                            {player.debt > 0
                              ? `Debt: ${player.debt.toLocaleString()}`
                              : (player.bankBalance ?? 0) > 0
                              ? `Vault: ${(player.bankBalance ?? 0).toLocaleString()}`
                              : 'Open'}
                          </span>
                        </button>
                      ) : (
                        <div className="p-3.5 rounded-lg bg-[#111113] border border-[#26262A]/80 text-xs text-zinc-400">
                          <span className="font-semibold text-zinc-200">No Central Banking:</span>{' '}
                          Lawless frontier ports operate outside Galactic Credit oversight. High-interest loans are available inside the Underworld Black Market.
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={!blackMarketAccess.available}
                        onClick={() => {
                          soundFX.playClick();
                          onSelectSubTab('BLACK_MARKET');
                        }}
                        className="w-full text-left p-3.5 rounded-lg bg-[#111113] border border-[#26262A] hover:border-rose-400/60 hover:bg-[#171719] disabled:bg-[#111113] disabled:border-[#26262A]/70 disabled:hover:border-[#26262A]/70 disabled:cursor-not-allowed transition-colors flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3">
                          <Skull
                            className={`w-5 h-5 shrink-0 ${
                              blackMarketAccess.available ? 'text-rose-400' : 'text-rose-400/50'
                            }`}
                          />
                          <div>
                            <div
                              className={`text-sm font-semibold ${
                                blackMarketAccess.available ? 'text-zinc-100' : 'text-zinc-400'
                              }`}
                            >
                              Underworld Black Market
                            </div>
                            <div
                              className={`text-xs mt-0.5 ${
                                blackMarketAccess.available ? 'text-zinc-400' : 'text-zinc-500'
                              }`}
                            >
                              {blackMarketAccess.available
                                ? 'Trade Restricted Stims, Syndicate credit, and contraband clearance'
                                : blackMarketAccess.reason}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`text-xs font-mono shrink-0 ${
                            blackMarketAccess.available ? 'text-rose-400' : 'text-rose-400/60'
                          }`}
                        >
                          {!blackMarketAccess.available
                            ? 'Locked'
                            : (player.syndicateDebt ?? 0) > 0
                            ? `Debt: ${(player.syndicateDebt ?? 0).toLocaleString()}`
                            : player.ship.cargo['neural_stims']?.quantity
                            ? `${player.ship.cargo['neural_stims'].quantity}t Stims`
                            : 'Open'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {resolvedSubTab === 'SHIPYARD' && (
          <ShipyardPanel
            system={system}
            player={player}
            shipStats={shipStats}
            onRefuel={onRefuel}
            onRepair={onRepair}
            onBuyUpgrade={onBuyUpgrade}
            onBuyShip={onBuyShip}
          />
        )}

        {resolvedSubTab === 'CONTRACTS' && (
          <ContractsPanel
            galaxy={galaxy}
            player={player}
            shipStats={shipStats}
            currentSystem={system}
            onAcceptContract={onAcceptContract}
            onCompleteContract={onCompleteContract}
            onBuyLicense={onBuyLicense}
            onPlotSystem={onPlotSystem}
          />
        )}

        {resolvedSubTab === 'CASINO' && (
          <CasinoPanel
            system={system}
            player={player}
            onCasinoDelta={onCasinoDelta}
          />
        )}

        {resolvedSubTab === 'BANK' && bankAvailable && (
          <BankPanel
            system={system}
            player={player}
            onTakeLoan={onTakeLoan}
            onRepayDebt={onRepayDebt}
            onBankDeposit={onBankDeposit}
            onBankWithdraw={onBankWithdraw}
          />
        )}

        {resolvedSubTab === 'BLACK_MARKET' && blackMarketAccess.available && (
          <BlackMarketPanel
            system={system}
            player={player}
            shipStats={shipStats}
            onBuyCommodity={onBuyCommodity}
            onSellCommodity={onSellCommodity}
            onAcceptContract={onAcceptContract}
            onTakeSyndicateLoan={onTakeSyndicateLoan}
            onRepaySyndicateDebt={onRepaySyndicateDebt}
            onBuyTransponder={onBuyTransponder}
            onClearLocalStanding={onClearLocalStanding}
          />
        )}

        {/* Bottom Spaceport Footer Bar */}
        <div className="px-4 lg:px-6 py-3 bg-[#171719]/82 backdrop-blur-md border-t border-[#26262A] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 text-xs text-zinc-400">
            <span style={{ color: faction.color }} className="font-medium">
              {faction.name}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-zinc-200 font-semibold">{system.name} Spaceport</span>
          </div>

          <div className="flex items-center gap-2">
            {resolvedSubTab !== 'OVERVIEW' && (
              <button
                type="button"
                onClick={() => {
                  soundFX.playClick();
                  onSelectSubTab('OVERVIEW');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#111113] border border-[#26262A] hover:border-[#34343A] text-zinc-200 hover:bg-[#171719] transition-colors"
              >
                <span>← Back to Spaceport</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                soundFX.playClick();
                onDepart();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-zinc-950 hover:bg-amber-300 transition-colors"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Depart</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
