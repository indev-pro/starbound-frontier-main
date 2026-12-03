import React, { useMemo, useState } from 'react';
import { Fuel, Shield, Wrench, Check } from 'lucide-react';
import {
  MODULE_TRANSFER_FEE,
  SHIP_CLASSES,
  SHIP_UPGRADES,
} from '../data/commodities';
import { ComputedShipStats } from '../engine/economyEngine';
import {
  getAdjustedFuelUnitCost,
  getAdjustedHullNetCost,
  getAdjustedModuleCost,
  getAdjustedRepairUnitCost,
  getFactionPerks,
} from '../engine/factionEngine';
import { PlayerState, StarSystem } from '../types/game';
import { soundFX } from '../utils/sound';

const SHIPYARD_BG_PATH =
  '/assets/aistudio/generated_batch_1796294175499_2__1__c589b792.webp';

interface ShipyardPanelProps {
  system: StarSystem;
  player: PlayerState;
  shipStats: ComputedShipStats;
  onRefuel: (amount: number, cost: number) => void;
  onRepair: (amount: number, cost: number) => void;
  onBuyUpgrade: (upgradeId: string) => void;
  onBuyShip: (shipClassId: string, transferUpgradeIds: string[], customName?: string) => void;
}

export const ShipyardPanel: React.FC<ShipyardPanelProps> = ({
  system,
  player,
  shipStats,
  onRefuel,
  onRepair,
  onBuyUpgrade,
  onBuyShip,
}) => {
  const localPerks = getFactionPerks(
    system.faction,
    player.reputation[system.faction] ?? 0
  );

  const fuelNeeded = Math.max(0, shipStats.maxFuel - player.ship.fuel);
  const fuelPricePerUnit = getAdjustedFuelUnitCost(system, localPerks);
  const affordableFuel = Math.min(
    fuelNeeded,
    Math.floor(player.credits / fuelPricePerUnit)
  );

  const hullDamage = Math.max(0, shipStats.maxHull - player.ship.hull);
  const repairCostPerPoint = getAdjustedRepairUnitCost(localPerks);
  const affordableRepair = Math.min(
    hullDamage,
    Math.floor(player.credits / repairCostPerPoint)
  );

  const currentShipDef =
    SHIP_CLASSES.find((s) => s.id === player.ship.classId) ?? SHIP_CLASSES[0];
  const tradeInValue = Math.round(currentShipDef.baseCost * 0.65);

  const [rawTransferIds, setRawTransferIds] = useState<string[]>([]);
  const [shipNames, setShipNames] = useState<Record<string, string>>({});
  const [bgFailed, setBgFailed] = useState(false);
  const selectedTransferIds = useMemo(
    () => rawTransferIds.filter((id) => player.ship.upgrades.includes(id)),
    [rawTransferIds, player.ship.upgrades]
  );

  const toggleTransferModule = (upgradeId: string) => {
    soundFX.playClick();
    setRawTransferIds((prev) =>
      prev.includes(upgradeId)
        ? prev.filter((id) => id !== upgradeId)
        : [...prev, upgradeId]
    );
  };

  const transferFee = selectedTransferIds.length * MODULE_TRANSFER_FEE;

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-transparent p-4 lg:p-6">
      {!bgFailed && (
        <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden select-none">
          <img
            src={SHIPYARD_BG_PATH}
            alt={`${system.name} orbital shipyard`}
            referrerPolicy="no-referrer"
            onError={() => setBgFailed(true)}
            className="w-full h-full object-cover object-[center_26%] opacity-78 transform-gpu"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 90% 65% at 50% 32%, rgba(11,11,12,0.25) 0%, rgba(11,11,12,0.78) 75%, rgba(11,11,12,0.92) 100%), linear-gradient(180deg, rgba(11,11,12,0.74) 0%, rgba(11,11,12,0.42) 36%, rgba(11,11,12,0.86) 100%)',
            }}
          />
        </div>
      )}
      <div className="relative z-10 max-w-[1320px] w-full mx-auto flex-1 min-h-0 flex flex-col gap-4">
        {/* Header */}
        <div className="shrink-0 border-b border-[#26262A] pb-3.5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <div className="text-xs text-zinc-400 flex flex-wrap items-center gap-1.5">
              <span>{system.name}</span>
              <span aria-hidden="true">·</span>
              <span>{system.hasShipyard ? 'Full Drydock Facilities' : 'Basic Docking Pad'}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-mono ${localPerks.toneClass}`}>
                {localPerks.factionName} ({localPerks.tier})
              </span>
              {localPerks.outfittingDiscount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-emerald-400">
                    -{Math.round(localPerks.outfittingDiscount * 100)}% Outfitting
                  </span>
                </>
              )}
            </div>
            <h1
              className="text-2xl font-bold text-zinc-50 mt-0.5"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Shipyard &amp; Outfitting
            </h1>
          </div>
          <div className="text-xs font-mono tabular-nums text-zinc-400">
            Upgrade Slots Used: {player.ship.upgrades.length} / {shipStats.upgradeSlots}
          </div>
        </div>

        {/* Active Vessel Status & Maintenance Row */}
        <div className="shrink-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Current Ship Summary */}
          <div className="lg:col-span-6 bg-[#171719]/86 backdrop-blur-sm border border-[#26262A] rounded-xl p-4 flex items-center gap-4">
            <div className="w-20 h-20 rounded-lg bg-[#0B0B0C] border border-[#26262A] shrink-0 overflow-hidden flex items-center justify-center">
              <img
                src={shipStats.imagePath}
                alt={shipStats.shipClassName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="flex-1 min-w-0 space-y-1.5">
              <div>
                <div className="text-xs text-zinc-400">{shipStats.role}</div>
                <h2
                  className="text-base font-semibold text-zinc-100 truncate"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {player.ship.customName} ({shipStats.shipClassName})
                </h2>
              </div>
              <div className="grid grid-cols-4 gap-3 text-xs font-mono tabular-nums pt-1">
                <div>
                  <div className="text-zinc-500 font-sans">Cargo</div>
                  <div className="text-zinc-100 font-semibold">
                    {shipStats.cargoUsed}/{shipStats.cargoCapacity}t
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500 font-sans">Shields</div>
                  <div className="text-cyan-300 font-semibold">
                    {shipStats.maxShields}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500 font-sans">Engine</div>
                  <div className="text-zinc-100 font-semibold">
                    {shipStats.enginePower}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500 font-sans">Firepower</div>
                  <div className="text-zinc-100 font-semibold">
                    {shipStats.firepower}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Fuel & Hull Maintenance */}
          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-[#171719]/86 backdrop-blur-sm border border-[#26262A] rounded-xl p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span className="inline-flex items-center gap-1.5 font-medium text-zinc-200">
                    <Fuel className="w-4 h-4 text-amber-400" />
                    Reactor Fuel
                  </span>
                  <span className="font-mono tabular-nums">
                    {fuelPricePerUnit} cr / unit
                  </span>
                </div>
                <div className="text-lg font-mono font-semibold text-zinc-100 tabular-nums mt-1.5">
                  {player.ship.fuel} / {shipStats.maxFuel}
                </div>
              </div>
              <button
                type="button"
                disabled={fuelNeeded === 0 || affordableFuel === 0}
                onClick={() => {
                  soundFX.playTrade();
                  onRefuel(
                    affordableFuel,
                    affordableFuel * fuelPricePerUnit
                  );
                }}
                className="w-full px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-zinc-950 hover:bg-amber-300 disabled:bg-[#111113] disabled:text-zinc-500 disabled:cursor-not-allowed transition-colors"
              >
                {fuelNeeded === 0
                  ? 'Tank Full'
                  : `Refuel +${affordableFuel} (${(
                      affordableFuel * fuelPricePerUnit
                    ).toLocaleString()} cr)`}
              </button>
            </div>

            <div className="bg-[#171719]/86 backdrop-blur-sm border border-[#26262A] rounded-xl p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span className="inline-flex items-center gap-1.5 font-medium text-zinc-200">
                    <Shield className="w-4 h-4 text-emerald-400" />
                    Hull Integrity
                  </span>
                  <span className="font-mono tabular-nums">
                    {repairCostPerPoint} cr / pt
                  </span>
                </div>
                <div className="text-lg font-mono font-semibold text-zinc-100 tabular-nums mt-1.5">
                  {player.ship.hull} / {shipStats.maxHull}
                </div>
              </div>
              <button
                type="button"
                disabled={hullDamage === 0 || affordableRepair === 0}
                onClick={() => {
                  soundFX.playTrade();
                  onRepair(
                    affordableRepair,
                    affordableRepair * repairCostPerPoint
                  );
                }}
                className="w-full px-4 py-2 text-xs font-semibold rounded-lg bg-[#111113] border border-[#26262A] text-zinc-100 hover:bg-[#171719] hover:border-[#34343A] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {hullDamage === 0
                  ? 'Hull Intact'
                  : `Repair +${affordableRepair} (${(
                      affordableRepair * repairCostPerPoint
                    ).toLocaleString()} cr)`}
              </button>
            </div>
          </div>
        </div>

        {/* Drydock Notice if not a full shipyard */}
        {!system.hasShipyard ? (
          <div className="bg-[#171719]/86 backdrop-blur-sm border border-[#26262A] rounded-xl p-6 text-sm text-zinc-400">
            {system.name} only operates a basic orbital fueling pad. Travel to a Trade
            Hub, Industrial, or High-Tech system with drydock facilities to purchase
            upgrades or commission new ship hulls.
          </div>
        ) : (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-5">
            {/* Modular Ship Upgrades Scroll Box */}
            <section className="lg:col-span-5 flex flex-col min-h-0 gap-2.5">
              <div className="shrink-0 flex items-center justify-between">
                <h2
                  className="text-base font-semibold text-zinc-100 inline-flex items-center gap-2"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  <Wrench className="w-4 h-4 text-amber-400" />
                  <span>Modular Upgrades</span>
                </h2>
                <span className="text-xs text-zinc-400 font-mono tabular-nums">
                  {shipStats.upgradeSlots - player.ship.upgrades.length} slot(s) open
                </span>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto bg-[#0B0B0C]/62 backdrop-blur-[2px] border border-[#26262A]/80 rounded-xl p-3 space-y-2.5">
                {SHIP_UPGRADES.map((upg) => {
                  const installed = player.ship.upgrades.includes(upg.id);
                  const slotsFull =
                    player.ship.upgrades.length >= shipStats.upgradeSlots;
                  const effectiveCost = getAdjustedModuleCost(upg.cost, localPerks);
                  const canAfford = player.credits >= effectiveCost;

                  return (
                    <div
                      key={upg.id}
                      className="bg-[#171719]/88 border border-[#26262A] rounded-xl p-4 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-zinc-100">
                            {upg.name}
                          </h3>
                          <span className="text-xs font-mono text-amber-400 tabular-nums">
                            {effectiveCost.toLocaleString()} cr
                            {effectiveCost < upg.cost && (
                              <span className="text-zinc-500 line-through ml-1.5">
                                {upg.cost.toLocaleString()}
                              </span>
                            )}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                          {upg.description}
                        </p>
                      </div>

                      {installed ? (
                        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                          <Check className="w-3.5 h-3.5" />
                          <span>Installed</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={slotsFull || !canAfford}
                          onClick={() => onBuyUpgrade(upg.id)}
                          className="w-full px-3 py-2 text-xs font-medium rounded-lg bg-[#111113] border border-[#26262A] text-zinc-100 hover:bg-[#171719] hover:border-[#34343A] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                          {slotsFull
                            ? 'No Open Slots'
                            : !canAfford
                            ? 'Insufficient Credits'
                            : 'Install Module'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Vessel Brokerage Scroll Box */}
            <section className="lg:col-span-7 flex flex-col min-h-0 gap-2.5">
              <div className="shrink-0 flex items-center justify-between">
                <h2
                  className="text-base font-semibold text-zinc-100"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Vessel Brokerage
                </h2>
                <span className="text-xs text-zinc-400 font-mono tabular-nums">
                  Current Hull Trade-In: {tradeInValue.toLocaleString()} cr
                </span>
              </div>

              {player.ship.upgrades.length > 0 && (
                <div className="shrink-0 bg-[#171719]/86 backdrop-blur-sm border border-[#26262A] rounded-xl p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-zinc-100">
                        Optional Module Transfer ({MODULE_TRANSFER_FEE.toLocaleString()} cr / module)
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        Select installed modules from {player.ship.customName} to move onto your new hull.
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          soundFX.playClick();
                          setRawTransferIds([...player.ship.upgrades]);
                        }}
                        className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-[#111113] border border-[#26262A] text-zinc-200 hover:bg-[#171719] hover:border-[#34343A] transition-colors"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundFX.playClick();
                          setRawTransferIds([]);
                        }}
                        className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-[#111113] border border-[#26262A] text-zinc-400 hover:text-zinc-200 hover:bg-[#171719] hover:border-[#34343A] transition-colors"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {player.ship.upgrades.map((uid) => {
                      const upg = SHIP_UPGRADES.find((u) => u.id === uid);
                      const checked = selectedTransferIds.includes(uid);
                      return (
                        <button
                          key={uid}
                          type="button"
                          onClick={() => toggleTransferModule(uid)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg border transition-colors ${
                            checked
                              ? 'bg-[#171719] border-amber-400/80 text-zinc-100'
                              : 'bg-[#0B0B0C] border-[#26262A] text-zinc-400 hover:border-[#34343A] hover:text-zinc-200'
                          }`}
                        >
                          <span
                            className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                              checked
                                ? 'bg-amber-400 border-amber-400 text-zinc-950'
                                : 'border-zinc-600'
                            }`}
                          >
                            {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </span>
                          <span>{upg?.name ?? uid}</span>
                          <span className="font-mono text-[11px] text-amber-400 tabular-nums">
                            +{MODULE_TRANSFER_FEE} cr
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex-1 min-h-0 overflow-y-auto bg-[#0B0B0C]/62 backdrop-blur-[2px] border border-[#26262A]/80 rounded-xl p-3 space-y-3">
                {SHIP_CLASSES.map((cls) => {
                  const isCurrent = cls.id === player.ship.classId;
                  const discountedHull = Math.round(
                    cls.baseCost * (1 - localPerks.outfittingDiscount)
                  );
                  const netCost = getAdjustedHullNetCost(
                    cls.baseCost,
                    tradeInValue,
                    localPerks
                  );
                  const totalCost = netCost + transferFee;
                  const canFitCargo = shipStats.cargoUsed <= cls.cargoCapacity;
                  const canFitModules = selectedTransferIds.length <= cls.upgradeSlots;
                  const canAfford = player.credits >= totalCost;

                  return (
                    <div
                      key={cls.id}
                      className={`bg-[#171719]/88 border rounded-xl p-5 flex flex-col justify-between gap-4 ${
                        isCurrent ? 'border-amber-500/60' : 'border-[#26262A]'
                      }`}
                    >
                      <div className="flex items-start gap-4">
                        <div className="w-20 h-20 rounded-lg bg-[#0B0B0C] border border-[#26262A] shrink-0 overflow-hidden flex items-center justify-center">
                          <img
                            src={cls.imagePath}
                            alt={cls.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-base font-semibold text-zinc-100">
                              {cls.name}
                            </h3>
                            <span className="text-xs font-mono text-amber-400 tabular-nums">
                              {discountedHull.toLocaleString()} cr
                              {discountedHull < cls.baseCost && (
                                <span className="text-zinc-500 line-through ml-1.5">
                                  {cls.baseCost.toLocaleString()}
                                </span>
                              )}
                            </span>
                          </div>
                          <div className="text-xs text-zinc-400">{cls.role}</div>
                          <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                            {cls.description}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 text-xs font-mono tabular-nums border-t border-[#26262A]/80 pt-3">
                        <div>
                          <div className="text-zinc-500 font-sans">Cargo</div>
                          <div className="text-zinc-100">{cls.cargoCapacity}t</div>
                        </div>
                        <div>
                          <div className="text-zinc-500 font-sans">Berths</div>
                          <div className="text-zinc-100">{cls.passengerCapacity}</div>
                        </div>
                        <div>
                          <div className="text-zinc-500 font-sans">Fuel</div>
                          <div className="text-zinc-100">{cls.maxFuel}</div>
                        </div>
                        <div>
                          <div className="text-zinc-500 font-sans">Hull</div>
                          <div className="text-zinc-100">{cls.maxHull}</div>
                        </div>
                        <div>
                          <div className="text-zinc-500 font-sans">Shields</div>
                          <div className="text-cyan-300">{cls.maxShields}</div>
                        </div>
                        <div>
                          <div className="text-zinc-500 font-sans">Fire</div>
                          <div className="text-zinc-100">{cls.firepower}</div>
                        </div>
                        <div>
                          <div className="text-zinc-500 font-sans">Slots</div>
                          <div className="text-zinc-100">{cls.upgradeSlots}</div>
                        </div>
                      </div>

                      {isCurrent ? (
                        <div className="text-xs font-medium text-amber-400">
                          Current Active Vessel
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {player.ship.upgrades.length > 0 && (
                            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-400">
                              <span>
                                Hull net: {netCost.toLocaleString()} cr
                              </span>
                              <span
                                className={
                                  !canFitModules
                                    ? 'text-rose-400'
                                    : selectedTransferIds.length > 0
                                    ? 'text-amber-400'
                                    : 'text-zinc-500'
                                }
                              >
                                {selectedTransferIds.length > 0
                                  ? `Transfer (${selectedTransferIds.length}/${cls.upgradeSlots} slots): +${transferFee.toLocaleString()} cr`
                                  : 'No modules selected'}
                              </span>
                            </div>
                          )}
                          <div>
                            <label
                              htmlFor={`ship-name-${cls.id}`}
                              className="block text-[11px] font-medium text-zinc-400 mb-1"
                            >
                              Name New Vessel
                            </label>
                            <input
                              id={`ship-name-${cls.id}`}
                              type="text"
                              maxLength={24}
                              value={shipNames[cls.id] ?? ''}
                              onChange={(e) =>
                                setShipNames((prev) => ({
                                  ...prev,
                                  [cls.id]: e.target.value,
                                }))
                              }
                              placeholder={`MV ${cls.name.split(' ')[0]}`}
                              className="w-full px-3 py-1.5 text-xs bg-[#111113] border border-[#26262A] rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={!canAfford || !canFitCargo || !canFitModules}
                            onClick={() => {
                              onBuyShip(cls.id, selectedTransferIds, shipNames[cls.id]);
                              setRawTransferIds([]);
                              setShipNames((prev) => {
                                const next = { ...prev };
                                delete next[cls.id];
                                return next;
                              });
                            }}
                            className="w-full px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-zinc-950 hover:bg-amber-300 disabled:bg-[#111113] disabled:text-zinc-500 disabled:cursor-not-allowed transition-colors"
                          >
                            {!canFitCargo
                              ? `Cargo Hold Too Full (${shipStats.cargoUsed}t > ${cls.cargoCapacity}t)`
                              : !canFitModules
                              ? `Exceeds Module Slots (${selectedTransferIds.length} > ${cls.upgradeSlots})`
                              : !canAfford
                              ? `Need ${totalCost.toLocaleString()} cr Total`
                              : selectedTransferIds.length > 0
                              ? `Commission Vessel (${totalCost.toLocaleString()} cr w/ transfer)`
                              : `Commission Vessel (${netCost.toLocaleString()} cr net)`}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
