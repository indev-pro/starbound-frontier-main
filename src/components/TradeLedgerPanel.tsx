import React, { useMemo, useState } from 'react';
import { Search, Navigation, Lock, Wrench } from 'lucide-react';
import { COMMODITIES, COMMODITY_MAP } from '../data/commodities';
import {
  getAdjustedBuyPrice,
  getAdjustedSellPrice,
  getFactionPerks,
} from '../engine/factionEngine';
import { CommodityClass, GalaxyState, PlayerState } from '../types/game';
import { formatGameDateWithDay } from '../utils/date';
import { soundFX } from '../utils/sound';

interface TradeLedgerPanelProps {
  galaxy: GalaxyState;
  player: PlayerState;
  hasTradeLedger: boolean;
  onPlotSystem: (systemId: string) => void;
  onOpenShipyard: () => void;
  embedded?: boolean;
}

const CLASS_FILTERS: ('All' | CommodityClass)[] = [
  'All',
  'Raw Materials',
  'Refined Goods',
  'Industrial',
  'Consumer & Agri',
  'High-Tech & Luxury',
];

export const TradeLedgerPanel: React.FC<TradeLedgerPanelProps> = ({
  galaxy,
  player,
  hasTradeLedger,
  onPlotSystem,
  onOpenShipyard,
  embedded = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState<'All' | CommodityClass>('All');

  const currentSys = galaxy.systems[player.currentSystemId];
  const currentMarket = currentSys?.market ?? {};
  const localPerks = currentSys
    ? getFactionPerks(currentSys.faction, player.reputation[currentSys.faction] ?? 0)
    : null;

  // Compute best arbitrage opportunities from current system to all scanned systems
  const arbitrageRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const rows: {
      commodityId: string;
      commodityName: string;
      category: CommodityClass;
      buyPrice: number;
      localStock: number;
      bestSellSystemId: string;
      bestSellSystemName: string;
      bestSellPrice: number;
      sellIntelDay: number;
      profitPerTon: number;
    }[] = [];

    for (const comm of COMMODITIES) {
      if (!comm.legal) continue;
      if (q && !comm.name.toLowerCase().includes(q)) continue;
      if (classFilter !== 'All' && comm.category !== classFilter) continue;

      const local = currentMarket[comm.id];
      if (!local) continue;

      const localBuyPrice = localPerks
        ? getAdjustedBuyPrice(local.price, localPerks)
        : local.price;
      const localSellPrice = localPerks
        ? getAdjustedSellPrice(local.price, localPerks)
        : local.price;

      let bestSysId = player.currentSystemId;
      let bestPrice = localSellPrice;
      let bestDay = galaxy.day;

      for (const [sysId, snap] of Object.entries(player.intelCache)) {
        if (sysId === player.currentSystemId) continue;
        const p = snap.prices[comm.id];
        if (p === undefined) continue;
        const targetSys = galaxy.systems[sysId];
        const targetPerks = targetSys
          ? getFactionPerks(targetSys.faction, player.reputation[targetSys.faction] ?? 0)
          : null;
        const adjSell = targetPerks ? getAdjustedSellPrice(p, targetPerks) : p;
        if (adjSell > bestPrice) {
          bestPrice = adjSell;
          bestSysId = sysId;
          bestDay = snap.day;
        }
      }

      const profit = bestPrice - localBuyPrice;
      if (bestSysId !== player.currentSystemId && profit > 0) {
        rows.push({
          commodityId: comm.id,
          commodityName: comm.name,
          category: comm.category,
          buyPrice: localBuyPrice,
          localStock: local.stock,
          bestSellSystemId: bestSysId,
          bestSellSystemName: galaxy.systems[bestSysId]?.name ?? 'Unknown',
          bestSellPrice: bestPrice,
          sellIntelDay: bestDay,
          profitPerTon: profit,
        });
      }
    }

    return rows.sort((a, b) => b.profitPerTon - a.profitPerTon);
  }, [searchQuery, classFilter, currentMarket, localPerks, player.intelCache, player.currentSystemId, player.reputation, galaxy]);

  const scannedCount = Object.keys(player.intelCache).length;

  if (!hasTradeLedger) {
    return (
      <div
        className={
          embedded
            ? 'py-10 flex items-center justify-center'
            : 'flex-1 overflow-y-auto bg-transparent p-4 lg:p-6 flex items-center justify-center'
        }
      >
        <div className="max-w-lg w-full bg-[#171719]/78 backdrop-blur-sm border border-[#26262A] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-[#111113] border border-[#26262A] text-amber-400">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-zinc-400">Module Required</div>
              <h1
                className="text-xl font-bold text-zinc-50"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Galactic Trade Ledger Offline
              </h1>
            </div>
          </div>

          <p className="text-sm text-zinc-400 leading-relaxed">
            Install a <span className="text-zinc-200 font-medium">Trade Relay</span> at a
            Shipyard to unlock live cross-system arbitrage tracking across your visited and
            mapped systems. Upgrade to a{' '}
            <span className="text-zinc-200 font-medium">Subspace Trade Relay</span> for
            long-range 3-hop remote market scanning.
          </p>

          <div className="pt-2 flex items-center justify-between gap-3 border-t border-[#26262A]">
            <span className="text-xs font-mono text-zinc-500 tabular-nums">
              {scannedCount} / {galaxy.systemOrder.length} systems charted
            </span>
            <button
              type="button"
              onClick={() => {
                soundFX.playClick();
                onOpenShipyard();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-zinc-950 hover:bg-amber-300 transition-colors"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Visit Shipyard</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        embedded
          ? 'flex-1 min-h-0 flex flex-col overflow-hidden'
          : 'flex-1 min-h-0 flex flex-col overflow-hidden bg-transparent p-4 lg:p-6'
      }
    >
      <div
        className={
          embedded
            ? 'flex-1 min-h-0 flex flex-col gap-4'
            : 'max-w-[1320px] w-full mx-auto flex-1 min-h-0 flex flex-col gap-5'
        }
      >
        {/* Header */}
        <div className="shrink-0 border-b border-[#26262A] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <div className="text-xs text-zinc-400">
              Origin: {galaxy.systems[player.currentSystemId]?.name} · {scannedCount} /{' '}
              {galaxy.systemOrder.length} Systems Indexed
            </div>
            <h1
              className="text-2xl font-bold text-zinc-50 mt-1"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Galactic Trade Ledger
            </h1>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-zinc-300">
            <span>Trades: {player.tradesCompleted}</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-400">
              Net Trading Profit: {player.netProfit.toLocaleString()} cr
            </span>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="shrink-0 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#171719]/78 backdrop-blur-sm border border-[#26262A] rounded-xl p-3">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter goods by name..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#111113] border border-[#26262A] rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto">
            {CLASS_FILTERS.map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => {
                  soundFX.playClick();
                  setClassFilter(cls);
                }}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  classFilter === cls
                    ? 'bg-[#111113] text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-[#111113]/60'
                }`}
              >
                {cls}
              </button>
            ))}
          </div>
        </div>

        {/* Arbitrage Table Scroll Box */}
        <div className="flex-1 min-h-0 bg-[#171719]/76 backdrop-blur-sm border border-[#26262A] rounded-xl overflow-hidden flex flex-col">
          <div className="flex-1 min-h-0 overflow-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-[#171719]/95 backdrop-blur-md z-10 shadow-[0_1px_0_0_#26262A]">
                <tr className="text-[11px] font-medium text-zinc-400">
                  <th className="py-3 px-4">Commodity</th>
                  <th className="py-3 px-3 text-right">Local Buy</th>
                  <th className="py-3 px-3 text-right">Stock</th>
                  <th className="py-3 px-4">Best Known Buyer</th>
                  <th className="py-3 px-3 text-right">Sell Price</th>
                  <th className="py-3 px-3 text-right">Est. Profit / t</th>
                  <th className="py-3 px-4 text-right">Route</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#26262A]/70 text-xs">
                {arbitrageRows.map((row) => (
                  <tr
                    key={row.commodityId}
                    className="hover:bg-[#111113]/50 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-zinc-100">
                        {row.commodityName}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        {COMMODITY_MAP[row.commodityId]?.category}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-200">
                      {row.buyPrice.toLocaleString()} cr
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-400">
                      {row.localStock}t
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-zinc-100 font-medium">
                        {row.bestSellSystemName}
                      </div>
                      <div className="text-[11px] text-zinc-500 font-mono tabular-nums">
                        Intel {formatGameDateWithDay(row.sellIntelDay)}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-200">
                      {row.bestSellPrice.toLocaleString()} cr
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-emerald-400">
                      +{row.profitPerTon.toLocaleString()} cr
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          soundFX.playClick();
                          onPlotSystem(row.bestSellSystemId);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#111113] border border-[#26262A] text-zinc-200 hover:bg-[#171719] hover:border-[#34343A] transition-colors"
                      >
                        <Navigation className="w-3.5 h-3.5 text-amber-400" />
                        <span>Plot Course</span>
                      </button>
                    </td>
                  </tr>
                ))}

                {arbitrageRows.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-10 text-center text-sm text-zinc-500"
                    >
                      No profitable export spreads found from current intel. Visit more
                      star systems to expand your ledger.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
