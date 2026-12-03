import React, { useMemo, useState } from 'react';
import {
  X,
  Coins,
  Fuel,
  Shield,
  Package,
  Compass,
  TrendingUp,
  Wrench,
  Trash2,
  Trophy,
  CheckCircle2,
} from 'lucide-react';
import {
  COMMODITY_MAP,
  FACTIONS,
  formatLicenseName,
  SHIP_CLASSES,
  SHIP_UPGRADES,
} from '../data/commodities';
import {
  evaluateAllMilestones,
  getEquippedTitleInfo,
  getUnlockedTitles,
  LEGEND_TITLE_ID,
  LEGEND_TITLE_LABEL,
  MILESTONE_CATEGORIES,
  TOTAL_MILESTONES,
} from '../data/milestones';
import {
  ComputedShipStats,
  getPassengersUsed,
} from '../engine/economyEngine';
import {
  getFactionPerks,
  getFactionTerritoryStats,
} from '../engine/factionEngine';
import { FactionId, GalaxyState, PlayerState, StarSystem } from '../types/game';
import { formatGameDate, formatGameDateWithDay } from '../utils/date';
import { soundFX } from '../utils/sound';

interface PlayerInfoModalProps {
  player: PlayerState;
  galaxy: GalaxyState;
  shipStats: ComputedShipStats;
  currentSystem: StarSystem;
  onClose: () => void;
  onJettisonCargo: (commodityId: string) => void;
  onSelectTitle: (titleId: string) => void;
}

type ProfileTab = 'VESSEL' | 'MILESTONES';

export const PlayerInfoModal: React.FC<PlayerInfoModalProps> = ({
  player,
  galaxy,
  shipStats,
  currentSystem,
  onClose,
  onJettisonCargo,
  onSelectTitle,
}) => {
  const [activeTab, setActiveTab] = useState<ProfileTab>('VESSEL');

  const cargoManifest = useMemo(() => {
    return Object.values(player.ship.cargo)
      .filter((item) => item.quantity > 0)
      .map((item) => {
        const def = COMMODITY_MAP[item.commodityId];
        const localPrice = currentSystem.market[item.commodityId]?.price ?? def?.basePrice ?? 0;
        const marketValue = localPrice * item.quantity;
        const totalCost = Math.round(item.avgCost * item.quantity);
        const unrealized = marketValue - totalCost;
        return {
          ...item,
          name: def?.name ?? item.commodityId,
          category: def?.category ?? 'Raw Materials',
          localPrice,
          marketValue,
          unrealized,
        };
      })
      .sort((a, b) => b.marketValue - a.marketValue);
  }, [player.ship.cargo, currentSystem.market]);

  const evaluatedMilestones = useMemo(
    () => evaluateAllMilestones(player, galaxy, shipStats),
    [player, galaxy, shipStats]
  );
  const unlockedCount = evaluatedMilestones.filter((m) => m.progress.unlocked).length;
  const equippedTitle = getEquippedTitleInfo(player);
  const unlockedTitles = useMemo(() => getUnlockedTitles(player), [player]);

  const totalCargoValue = cargoManifest.reduce((s, c) => s + c.marketValue, 0);
  const currentShipDef =
    SHIP_CLASSES.find((s) => s.id === player.ship.classId) ?? SHIP_CLASSES[0];
  const shipTradeInValue = Math.round(currentShipDef.baseCost * 0.65);
  const totalNetWorth = player.credits + totalCargoValue + shipTradeInValue;

  const estMaxJumpRangeLy = Math.round(
    (player.ship.fuel / Math.max(1, shipStats.jumpEfficiency)) * 100
  );

  const fuelPct = Math.round(
    (player.ship.fuel / Math.max(1, shipStats.maxFuel)) * 100
  );
  const hullPct = Math.round(
    (player.ship.hull / Math.max(1, shipStats.maxHull)) * 100
  );
  const passengersUsed = getPassengersUsed(player.activeContracts);
  const ownedLicenses = player.licenses ?? ['Cargo'];
  const autoLoadCharters = useMemo(
    () =>
      player.activeContracts.filter(
        (c) => c.status === 'Active' && c.loadMode === 'auto' && (c.quantity ?? 0) > 0
      ),
    [player.activeContracts]
  );
  const centralDebt = player.debt ?? 0;
  const syndicateDebt = player.syndicateDebt ?? 0;
  const transponderJumps = player.transponderJumps ?? 0;
  const territoryStats = useMemo(() => getFactionTerritoryStats(galaxy), [galaxy]);

  return (
    <div className="fixed inset-0 z-50 bg-[#0B0B0C]/55 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-[#171719] border border-[#26262A] rounded-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#171719] border-b border-[#26262A] flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
          <div>
            <div className="text-xs text-zinc-400 flex flex-wrap items-center gap-2">
              <span className="font-mono text-zinc-200">
                {formatGameDateWithDay(galaxy.day)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{galaxy.difficulty} Charter</span>
              <span aria-hidden="true">·</span>
              <span>
                Licenses: {ownedLicenses.map(formatLicenseName).join(', ')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">Seed {galaxy.seed}</span>
            </div>
            <h2
              className="text-xl font-bold text-zinc-50 mt-0.5 flex flex-wrap items-center gap-2"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              <span className="text-xs font-sans font-semibold text-amber-300 bg-amber-400/15 border border-amber-400/40 rounded px-2 py-0.5">
                {equippedTitle.label}
              </span>
              <span>
                {player.captainName} · {player.ship.customName}
              </span>
            </h2>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <div className="flex items-center gap-1 p-1 bg-[#0B0B0C] border border-[#26262A] rounded-lg">
              <button
                type="button"
                onClick={() => {
                  soundFX.playClick();
                  setActiveTab('VESSEL');
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'VESSEL'
                    ? 'bg-[#171719] text-zinc-50'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Vessel &amp; Manifest
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFX.playClick();
                  setActiveTab('MILESTONES');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'MILESTONES'
                    ? 'bg-[#171719] text-amber-400'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>Career Milestones</span>
                <span className="font-mono tabular-nums text-zinc-400">
                  ({unlockedCount}/{TOTAL_MILESTONES})
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                soundFX.playClick();
                onClose();
              }}
              className="p-2 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-[#111113] transition-colors"
              aria-label="Close Player Info"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Locked Tab Body with Internal Scroll Boxes */}
        {activeTab === 'VESSEL' ? (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden p-5 gap-4">
            {/* Top KPI Grid: Finances & Core Resources */}
            <div className="shrink-0 grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="p-4 rounded-xl bg-[#111113] border border-[#26262A]">
                <div className="text-xs text-zinc-400 inline-flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5 text-amber-400" />
                  <span>Total Credits</span>
                </div>
                <div className="text-xl font-mono font-bold text-amber-400 tabular-nums mt-1.5">
                  {player.credits.toLocaleString()} cr
                </div>
                <div className="text-[11px] font-mono text-zinc-500 tabular-nums mt-0.5">
                  Net Worth: {totalNetWorth.toLocaleString()} cr
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#111113] border border-[#26262A]">
                <div className="text-xs text-zinc-400 inline-flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Realized Profit</span>
                </div>
                <div
                  className={`text-xl font-mono font-bold tabular-nums mt-1.5 ${
                    player.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {player.netProfit >= 0 ? '+' : ''}
                  {player.netProfit.toLocaleString()} cr
                </div>
                <div className="text-[11px] font-mono text-zinc-500 tabular-nums mt-0.5">
                  {player.tradesCompleted} trades completed
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#111113] border border-[#26262A]">
                <div className="text-xs text-zinc-400 inline-flex items-center gap-1.5">
                  <Fuel className="w-3.5 h-3.5 text-sky-400" />
                  <span>Reactor Fuel (Gas)</span>
                </div>
                <div className="text-xl font-mono font-bold text-zinc-100 tabular-nums mt-1.5">
                  {player.ship.fuel} / {shipStats.maxFuel}
                </div>
                <div className="text-[11px] font-mono text-zinc-500 tabular-nums mt-0.5">
                  {fuelPct}% tank · ~{estMaxJumpRangeLy} ly range
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#111113] border border-[#26262A]">
                <div className="text-xs text-zinc-400 inline-flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Hull &amp; Shields</span>
                </div>
                <div className="text-xl font-mono font-bold text-zinc-100 tabular-nums mt-1.5">
                  {player.ship.hull} / {shipStats.maxHull}
                </div>
                <div className="text-[11px] font-mono text-cyan-300 tabular-nums mt-0.5">
                  {hullPct}% hull · {shipStats.maxShields} Shields
                </div>
              </div>
            </div>

            {(centralDebt > 0 || syndicateDebt > 0 || transponderJumps > 0) && (
              <div className="shrink-0 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                {centralDebt > 0 && (
                  <div className="p-3 rounded-lg bg-[#111113] border border-amber-500/40 flex items-center justify-between font-mono tabular-nums">
                    <span className="font-sans text-zinc-400">Central Bank Debt</span>
                    <span className="text-amber-300 font-semibold">
                      {centralDebt.toLocaleString()} cr
                    </span>
                  </div>
                )}
                {syndicateDebt > 0 && (
                  <div className="p-3 rounded-lg bg-[#111113] border border-rose-500/40 flex items-center justify-between font-mono tabular-nums">
                    <span className="font-sans text-zinc-400">Syndicate Tab (3.5%/d)</span>
                    <span className="text-rose-400 font-semibold">
                      {syndicateDebt.toLocaleString()} cr
                    </span>
                  </div>
                )}
                {transponderJumps > 0 && (
                  <div className="p-3 rounded-lg bg-[#111113] border border-cyan-500/40 flex items-center justify-between font-mono tabular-nums">
                    <span className="font-sans text-zinc-400">Forged Transponder</span>
                    <span className="text-cyan-300 font-semibold">
                      {transponderJumps} jump{transponderJumps === 1 ? '' : 's'}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Vessel Specs & Exploration Metrics */}
            <div className="shrink-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 p-4 rounded-xl bg-[#111113] border border-[#26262A] flex flex-col sm:flex-row items-center gap-4">
                <div className="w-24 h-24 rounded-lg bg-[#0B0B0C] border border-[#26262A] shrink-0 overflow-hidden flex items-center justify-center">
                  <img
                    src={shipStats.imagePath}
                    alt={shipStats.shipClassName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>

                <div className="flex-1 w-full space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs text-zinc-400">{shipStats.role}</div>
                      <div className="text-base font-semibold text-zinc-100">
                        {shipStats.shipClassName}
                      </div>
                    </div>
                    <span className="text-xs font-mono text-zinc-400 tabular-nums">
                      Trade-In: {shipTradeInValue.toLocaleString()} cr
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-2 text-xs font-mono tabular-nums pt-2 border-t border-[#26262A]/80">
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
                    <div>
                      <div className="text-zinc-500 font-sans">Fuel / 100ly</div>
                      <div className="text-zinc-100 font-semibold">
                        {shipStats.jumpEfficiency} u
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-500 font-sans">Scanner</div>
                      <div className="text-zinc-100 font-semibold">
                        {shipStats.scannerRange === 0
                          ? 'None'
                          : `${shipStats.scannerRange} hop${
                              shipStats.scannerRange > 1 ? 's' : ''
                            }`}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Installed Upgrades & Exploration */}
              <div className="lg:col-span-5 p-4 rounded-xl bg-[#111113] border border-[#26262A] space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-200 inline-flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5 text-amber-400" />
                    Installed Modules
                  </span>
                  <span className="font-mono text-zinc-400 tabular-nums">
                    {player.ship.upgrades.length} / {shipStats.upgradeSlots} slots
                  </span>
                </div>

                {player.ship.upgrades.length === 0 ? (
                  <div className="text-xs text-zinc-500">
                    No modular upgrades installed yet. Visit a Shipyard to equip cargo
                    racks, auxiliary fuel cells, or scanners.
                  </div>
                ) : (
                  <div className="max-h-20 overflow-y-auto pr-1 space-y-1">
                    {player.ship.upgrades.map((uid) => {
                      const upg = SHIP_UPGRADES.find((u) => u.id === uid);
                      return (
                        <div key={uid} className="text-xs text-zinc-300">
                          {upg?.name ?? uid}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="pt-2 border-t border-[#26262A]/80 flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="font-sans text-zinc-400">Passenger Berths</span>
                  <span className="text-zinc-100 font-semibold">
                    {passengersUsed} / {shipStats.passengerCapacity}
                  </span>
                </div>

                <div className="pt-2 border-t border-[#26262A]/80 flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="font-sans text-zinc-400 inline-flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-zinc-400" />
                    Systems Visited
                  </span>
                  <span className="text-zinc-100 font-semibold">
                    {player.systemsVisited} / {galaxy.systemOrder.length}
                  </span>
                </div>
              </div>
            </div>

            {/* Cargo Manifest */}
            <div className="flex-1 min-h-0 flex flex-col gap-2">
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-zinc-100 inline-flex items-center gap-2">
                  <Package className="w-4 h-4 text-amber-400" />
                  <span>Cargo Hold Manifest</span>
                </h3>
                <span className="text-xs font-mono tabular-nums text-zinc-400">
                  {shipStats.cargoUsed} / {shipStats.cargoCapacity}t used
                  {shipStats.charterCargoUsed > 0
                    ? ` (${shipStats.charterCargoUsed}t locked charter)`
                    : ''}{' '}
                  · Trade Value {totalCargoValue.toLocaleString()} cr
                </span>
              </div>

              {cargoManifest.length === 0 && autoLoadCharters.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#111113] border border-[#26262A] text-xs text-zinc-500">
                  Cargo hold is currently empty. Visit a Station Market to purchase
                  commodities or accept an Auto-Load Charter.
                </div>
              ) : (
                <div className="flex-1 min-h-0 rounded-xl bg-[#111113] border border-[#26262A] overflow-hidden flex flex-col">
                  <div className="flex-1 min-h-0 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-[#111113] z-10 shadow-[0_1px_0_0_#26262A]">
                      <tr className="text-[11px] text-zinc-400">
                        <th className="py-2.5 px-4">Commodity / Freight</th>
                        <th className="py-2.5 px-3 text-right">Qty</th>
                        <th className="py-2.5 px-3 text-right">Avg Cost</th>
                        <th className="py-2.5 px-3 text-right">Local Value</th>
                        <th className="py-2.5 px-3 text-right">Unrealized P&amp;L</th>
                        <th className="py-2.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#26262A]/70">
                      {autoLoadCharters.map((ctr) => {
                        const commName =
                          (ctr.commodityId && COMMODITY_MAP[ctr.commodityId]?.name) ||
                          'Client Freight';
                        const destName =
                          galaxy.systems[ctr.destinationSystemId]?.name ??
                          ctr.destinationSystemId;
                        return (
                          <tr key={`charter_${ctr.id}`} className="bg-amber-400/5">
                            <td className="py-2.5 px-4">
                              <div className="font-medium text-amber-200">
                                {commName}{' '}
                                <span className="text-[11px] text-amber-400">
                                  (Auto-Load Charter)
                                </span>
                              </div>
                              <div className="text-[11px] text-zinc-400">
                                Client Freight → Deliver to {destName}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-300">
                              {ctr.quantity}t
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-zinc-500">
                              Client
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-400">
                              {ctr.rewardCredits.toLocaleString()} cr fee
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-zinc-500">
                              Locked
                            </td>
                            <td className="py-2.5 px-4 text-right text-[11px] text-amber-400 font-medium">
                              Sealed Hold
                            </td>
                          </tr>
                        );
                      })}
                      {cargoManifest.map((item) => (
                        <tr key={item.commodityId}>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-zinc-100">{item.name}</div>
                            <div className="text-[11px] text-zinc-500">{item.category}</div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-zinc-200">
                            {item.quantity}t
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-zinc-400">
                            {Math.round(item.avgCost).toLocaleString()} cr
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-zinc-100">
                            {item.marketValue.toLocaleString()} cr
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                              item.unrealized >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {item.unrealized >= 0 ? '+' : ''}
                            {item.unrealized.toLocaleString()} cr
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => onJettisonCargo(item.commodityId)}
                              title="Jettison Cargo"
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded bg-[#171719] border border-[#26262A] text-zinc-400 hover:text-rose-400 hover:border-rose-500/40 transition-colors"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Jettison</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                </div>
              )}
            </div>

            {/* Faction Standing & Territory Perks (Internally Scrollable) */}
            <div className="shrink-0 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-zinc-100">
                  Faction Standing &amp; Territory Perks
                </h3>
                <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                  {galaxy.systemOrder.length} Sector Systems
                </span>
              </div>
              <div className="max-h-[168px] overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {(Object.keys(FACTIONS) as FactionId[]).map((fid) => {
                  const rep = player.reputation[fid] ?? 0;
                  const perks = getFactionPerks(fid, rep);
                  const tStat = territoryStats[fid];

                  return (
                    <div
                      key={fid}
                      className="p-3 rounded-lg bg-[#111113] border border-[#26262A] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: perks.factionColor }}
                          />
                          <span className="text-xs font-semibold text-zinc-100 truncate">
                            {perks.factionName}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono tabular-nums text-zinc-500 shrink-0">
                          {tStat.totalSystems} sys · {tStat.borderNodes} bdr
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                        <span className={perks.toneClass}>
                          {perks.tier} ({rep > 0 ? `+${rep}` : rep})
                        </span>
                        <span className="text-zinc-400">{perks.tariffLabel}</span>
                      </div>

                      <div className="h-1 w-full rounded bg-[#0B0B0C] overflow-hidden">
                        <div
                          className="h-full transition-[width] duration-300"
                          style={{
                            width: `${perks.progressPct}%`,
                            backgroundColor: perks.factionColor,
                          }}
                        />
                      </div>

                      <div className="space-y-0.5 pt-0.5">
                        {perks.perkBullets.map((b) => (
                          <div
                            key={b.tierRequired}
                            className={`text-[10px] leading-snug ${
                              b.active ? 'text-emerald-400' : 'text-zinc-500'
                            }`}
                          >
                            [{b.tierRequired}] {b.label}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden p-5 gap-4">
            {/* Milestone Overview & Captain Title Selector */}
            <div className="shrink-0 p-4 rounded-xl bg-[#111113] border border-[#26262A] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-zinc-400">
                    Voyage Honors &amp; Active Captain Title
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 mt-0.5">
                    <span className="text-xl font-mono font-bold text-amber-400 tabular-nums">
                      {unlockedCount} / {TOTAL_MILESTONES} Milestones
                    </span>
                    <span className="text-zinc-600" aria-hidden="true">·</span>
                    <span className="text-xs font-semibold text-amber-300 bg-amber-400/15 border border-amber-400/40 rounded px-2 py-0.5">
                      Equipped: {equippedTitle.label}
                    </span>
                  </div>
                </div>

                <div className="w-full sm:w-64 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums text-zinc-400">
                    <span>Career Progress</span>
                    <span>
                      {Math.round((unlockedCount / Math.max(1, TOTAL_MILESTONES)) * 100)}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#0B0B0C] border border-[#26262A] overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-[width] duration-300"
                      style={{
                        width: `${Math.round(
                          (unlockedCount / Math.max(1, TOTAL_MILESTONES)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Unlocked Titles Switcher */}
              <div className="pt-3 border-t border-[#26262A]/80 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-300">
                    Unlocked Captain Titles ({unlockedTitles.length - 1}/{TOTAL_MILESTONES + 1} earned)
                  </span>
                  <span className="text-[11px] text-zinc-500">
                    Click any earned title to equip on your Captain badge
                  </span>
                </div>
                <div className="max-h-24 overflow-y-auto pr-1 flex flex-wrap gap-1.5">
                  {unlockedTitles.map((t) => {
                    const isEquipped = equippedTitle.id === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          soundFX.playClick();
                          onSelectTitle(t.id);
                        }}
                        title={t.source}
                        className={`px-2.5 py-1 text-xs rounded-lg border transition-colors ${
                          isEquipped
                            ? 'bg-amber-400 text-zinc-950 border-amber-300 font-semibold'
                            : 'bg-[#171719] border-[#26262A] text-zinc-300 hover:border-amber-400/50 hover:text-zinc-100'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                  {unlockedCount < TOTAL_MILESTONES && (
                    <span
                      title="Unlock all 12 Career Milestones to earn Frontier Legend"
                      className="px-2.5 py-1 text-xs rounded-lg border border-[#26262A]/80 bg-[#171719]/60 text-zinc-500"
                    >
                      {LEGEND_TITLE_LABEL} (12/12)
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Grouped Milestones Scroll Box */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-5">
            {MILESTONE_CATEGORIES.map((category) => {
              const items = evaluatedMilestones.filter(
                (m) => m.def.category === category
              );
              return (
                <div key={category} className="space-y-2.5">
                  <h3 className="text-sm font-semibold text-zinc-100">{category}</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {items.map(({ def, progress, unlockedDay }) => {
                      const pct = Math.min(
                        100,
                        Math.round(
                          (progress.current / Math.max(1, progress.target)) * 100
                        )
                      );
                      const isTitleEquipped = equippedTitle.id === def.id;

                      return (
                        <div
                          key={def.id}
                          className={`p-4 rounded-xl border flex flex-col justify-between gap-2.5 ${
                            progress.unlocked
                              ? 'bg-[#171719] border-amber-400/50'
                              : 'bg-[#0B0B0C] border-[#26262A]'
                          }`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="text-sm font-semibold text-zinc-100 leading-snug">
                                {def.title}
                              </div>
                              {progress.unlocked ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                              ) : (
                                <Trophy className="w-4 h-4 text-zinc-600 shrink-0 mt-0.5" />
                              )}
                            </div>

                            <p className="text-xs text-zinc-400 leading-relaxed">
                              {def.description}
                            </p>
                          </div>

                          <div className="space-y-2 pt-1">
                            {/* Connected Captain Title Badge & Equip Action */}
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#26262A]/80">
                              <span className="text-[11px] text-zinc-400 truncate">
                                Title:{' '}
                                <span
                                  className={
                                    progress.unlocked
                                      ? 'text-amber-300 font-semibold'
                                      : 'text-zinc-300 font-medium'
                                  }
                                >
                                  {def.captainTitle}
                                </span>
                              </span>

                              {progress.unlocked && (
                                <button
                                  type="button"
                                  disabled={isTitleEquipped}
                                  onClick={() => {
                                    soundFX.playClick();
                                    onSelectTitle(def.id);
                                  }}
                                  className={`px-2 py-0.5 text-[11px] font-medium rounded border transition-colors shrink-0 ${
                                    isTitleEquipped
                                      ? 'bg-amber-400/20 border-amber-400/60 text-amber-300 cursor-default'
                                      : 'bg-[#171719] border-[#26262A] text-zinc-200 hover:border-amber-400/60 hover:text-amber-200'
                                  }`}
                                >
                                  {isTitleEquipped ? 'Equipped' : 'Equip'}
                                </button>
                              )}
                            </div>

                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                                <span
                                  className={
                                    progress.unlocked ? 'text-emerald-400' : 'text-zinc-400'
                                  }
                                >
                                  {progress.unlocked
                                    ? `Unlocked · Day ${unlockedDay ?? galaxy.day}`
                                    : 'In Progress'}
                                </span>
                                <span className="text-zinc-200">
                                  {progress.current.toLocaleString()} /{' '}
                                  {progress.target.toLocaleString()}
                                </span>
                              </div>

                              <div className="h-1.5 w-full rounded-full bg-[#0B0B0C] overflow-hidden">
                                <div
                                  className={`h-full transition-[width,background-color] duration-300 ${
                                    progress.unlocked ? 'bg-emerald-400' : 'bg-amber-400/80'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>

                              {progress.unlocked && unlockedDay !== null && (
                                <div className="text-[11px] font-mono text-zinc-500">
                                  {formatGameDate(unlockedDay)}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="px-6 py-3 bg-[#171719] border-t border-[#26262A] flex justify-end shrink-0">
          <button
            type="button"
            onClick={() => {
              soundFX.playClick();
              onClose();
            }}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#111113] text-zinc-100 hover:bg-[#171719] transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
