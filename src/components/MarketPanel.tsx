import React, { useMemo, useState } from 'react';
import {
  Search,
  Factory,
  BarChart3,
  Lock,
  ShieldAlert,
  Snowflake,
  Mountain,
  Gem,
  FlaskConical,
  Wheat,
  Fish,
  Shirt,
  Sparkles,
  Layers,
  Hexagon,
  BatteryCharging,
  Thermometer,
  Hammer,
  Bot,
  Cpu,
  HeartPulse,
  Atom,
  Package,
  X,
} from 'lucide-react';
import {
  COMMODITIES,
  COMMODITY_MAP,
  MANUFACTURING_RECIPES,
} from '../data/commodities';
import { ComputedShipStats } from '../engine/economyEngine';
import {
  getAdjustedBuyPrice,
  getAdjustedProcessingFee,
  getAdjustedSellPrice,
  getFactionPerks,
} from '../engine/factionEngine';
import {
  CommodityClass,
  CommodityDef,
  GalaxyState,
  ManufacturingRecipe,
  PlayerState,
  StarSystem,
} from '../types/game';
import { soundFX } from '../utils/sound';
import { TradeLedgerPanel } from './TradeLedgerPanel';

interface MarketPanelProps {
  galaxy: GalaxyState;
  system: StarSystem;
  player: PlayerState;
  shipStats: ComputedShipStats;
  onBuyCommodity: (commodityId: string, quantity: number) => void;
  onSellCommodity: (commodityId: string, quantity: number) => void;
  onManufacture: (recipe: ManufacturingRecipe, batches: number) => void;
  onPlotSystem: (systemId: string) => void;
  onOpenShipyard: () => void;
  onClose: () => void;
}

const CLASS_FILTERS: ('All' | CommodityClass)[] = [
  'All',
  'Raw Materials',
  'Refined Goods',
  'Industrial',
  'Consumer & Agri',
  'High-Tech & Luxury',
];

interface CommodityVisual {
  icon: React.FC<{ className?: string }>;
  tileClass: string;
  barClass: string;
}

function getCommodityVisual(comm: CommodityDef): CommodityVisual {
  switch (comm.id) {
    case 'water_ice':
      return {
        icon: Snowflake,
        tileClass: 'bg-sky-500/15 border-sky-400/35 text-sky-300',
        barClass: 'bg-sky-400',
      };
    case 'raw_ore':
      return {
        icon: Hammer,
        tileClass: 'bg-amber-500/15 border-amber-400/35 text-amber-300',
        barClass: 'bg-amber-400',
      };
    case 'silicates':
      return {
        icon: Mountain,
        tileClass: 'bg-zinc-500/15 border-zinc-400/35 text-zinc-300',
        barClass: 'bg-zinc-400',
      };
    case 'deuterium':
      return {
        icon: FlaskConical,
        tileClass: 'bg-teal-500/15 border-teal-400/40 text-teal-300',
        barClass: 'bg-teal-400',
      };
    case 'grain_rations':
      return {
        icon: Wheat,
        tileClass: 'bg-yellow-500/15 border-yellow-400/35 text-yellow-300',
        barClass: 'bg-yellow-400',
      };
    case 'synth_protein':
      return {
        icon: Fish,
        tileClass: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300',
        barClass: 'bg-emerald-400',
      };
    case 'textiles':
      return {
        icon: Shirt,
        tileClass: 'bg-rose-500/15 border-rose-400/35 text-rose-300',
        barClass: 'bg-rose-400',
      };
    case 'spices_lux':
      return {
        icon: Sparkles,
        tileClass: 'bg-amber-500/15 border-amber-400/35 text-amber-300',
        barClass: 'bg-amber-400',
      };
    case 'alloy_plates':
      return {
        icon: Layers,
        tileClass: 'bg-slate-400/15 border-slate-400/35 text-slate-200',
        barClass: 'bg-slate-400',
      };
    case 'polymers':
      return {
        icon: Hexagon,
        tileClass: 'bg-violet-500/15 border-violet-400/35 text-violet-300',
        barClass: 'bg-violet-400',
      };
    case 'fuel_cells':
      return {
        icon: BatteryCharging,
        tileClass: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300',
        barClass: 'bg-emerald-400',
      };
    case 'cryo_coolant':
      return {
        icon: Thermometer,
        tileClass: 'bg-cyan-500/15 border-cyan-400/35 text-cyan-300',
        barClass: 'bg-cyan-400',
      };
    case 'machinery':
      return {
        icon: Gem,
        tileClass: 'bg-orange-500/15 border-orange-400/35 text-orange-300',
        barClass: 'bg-orange-400',
      };
    case 'robotics':
      return {
        icon: Bot,
        tileClass: 'bg-sky-500/15 border-sky-400/35 text-sky-300',
        barClass: 'bg-sky-400',
      };
    case 'microchips':
      return {
        icon: Cpu,
        tileClass: 'bg-indigo-500/15 border-indigo-400/35 text-indigo-300',
        barClass: 'bg-indigo-400',
      };
    case 'medkits':
      return {
        icon: HeartPulse,
        tileClass: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300',
        barClass: 'bg-emerald-400',
      };
    case 'quantum_cores':
      return {
        icon: Atom,
        tileClass: 'bg-teal-500/15 border-teal-400/40 text-teal-300',
        barClass: 'bg-teal-400',
      };
    default:
      return {
        icon: Package,
        tileClass: 'bg-zinc-800 border-zinc-700 text-zinc-300',
        barClass: 'bg-zinc-400',
      };
  }
}

const CommodityThumbnail: React.FC<{
  commodity: CommodityDef;
  imageKey?: string;
  imagePathOverride?: string;
  sizeClass: string;
  iconSizeClass: string;
  failedIds: Record<string, boolean>;
  onImageError: (id: string) => void;
}> = ({
  commodity,
  imageKey,
  imagePathOverride,
  sizeClass,
  iconSizeClass,
  failedIds,
  onImageError,
}) => {
  const vis = getCommodityVisual(commodity);
  const Icon = vis.icon;
  const key = imageKey ?? commodity.id;
  const src = imagePathOverride ?? commodity.imagePath;
  const showImage = Boolean(src) && !failedIds[key];

  return (
    <div
      className={`${sizeClass} border flex items-center justify-center shrink-0 overflow-hidden bg-[#0B0B0C] ${vis.tileClass}`}
    >
      {showImage ? (
        <img
          src={src}
          alt={commodity.name}
          referrerPolicy="no-referrer"
          onError={() => onImageError(key)}
          className="w-full h-full object-cover"
        />
      ) : (
        <Icon className={iconSizeClass} />
      )}
    </div>
  );
};

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x},${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? i : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

const ConsolePriceChart: React.FC<{
  values: number[];
  basePrice: number;
  commodityId: string;
}> = ({ values, basePrice, commodityId }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (values.length < 2) {
    return (
      <div className="h-36 flex items-center justify-center text-xs text-zinc-500">
        Collecting price history...
      </div>
    );
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(1, max - min);
  const w = 360;
  const h = 132;
  const padX = 4;
  const padY = 12;

  const coords = values.map((v, idx) => {
    const x = padX + (idx / (values.length - 1)) * (w - padX * 2);
    const y = h - padY - ((v - min) / range) * (h - padY * 2);
    return { x, y, val: v };
  });

  const linePath = buildSmoothPath(coords);
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)},${h} L ${coords[0].x.toFixed(1)},${h} Z`;
  const gradId = `console_area_${commodityId}`;

  const activePoint = hoverIdx !== null ? coords[hoverIdx] : null;
  const daysAgo = hoverIdx !== null ? values.length - 1 - hoverIdx : 0;
  const avgY = h - padY - ((Math.min(max, Math.max(min, basePrice)) - min) / range) * (h - padY * 2);

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-500">
        <span>High</span>
        <span>{max.toLocaleString()} cr</span>
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="w-full h-32 overflow-visible cursor-crosshair block"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2DD4BF" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#2DD4BF" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* High & Low Horizontal Guides */}
          <line
            x1={padX}
            y1={padY}
            x2={w - padX}
            y2={padY}
            stroke="rgba(63, 63, 70, 0.45)"
            strokeWidth="1"
          />
          <line
            x1={padX}
            y1={avgY}
            x2={w - padX}
            y2={avgY}
            stroke="rgba(113, 113, 122, 0.28)"
            strokeDasharray="3 4"
            strokeWidth="1"
          />
          <line
            x1={padX}
            y1={h - padY}
            x2={w - padX}
            y2={h - padY}
            stroke="rgba(63, 63, 70, 0.55)"
            strokeWidth="1"
          />

          {/* Gradient Area + Smooth Curve */}
          <path d={areaPath} fill={`url(#${gradId})`} />
          <path
            d={linePath}
            fill="none"
            stroke="#2DD4BF"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Endpoint Dot */}
          <circle
            cx={coords[coords.length - 1].x}
            cy={coords[coords.length - 1].y}
            r="3"
            fill="#5EEAD4"
          />

          {/* Interactive Hover Marker */}
          {activePoint && (
            <>
              <line
                x1={activePoint.x}
                y1={padY}
                x2={activePoint.x}
                y2={h - padY}
                stroke="rgba(244, 244, 245, 0.32)"
                strokeWidth="1"
              />
              <circle
                cx={activePoint.x}
                cy={activePoint.y}
                r="4.5"
                fill="#171719"
                stroke="#5EEAD4"
                strokeWidth="2"
              />
            </>
          )}

          {/* Hit Zones */}
          {coords.map((p, idx) => (
            <rect
              key={idx}
              x={p.x - w / values.length / 2}
              y={0}
              width={w / values.length}
              height={h}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(idx)}
            />
          ))}
        </svg>

        {activePoint && (
          <div className="absolute top-1 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-[#111113]/95 border border-[#34343A] text-[11px] font-mono tabular-nums text-zinc-100 whitespace-nowrap pointer-events-none">
            {daysAgo === 0 ? 'Now' : `${daysAgo}d ago`}: {activePoint.val.toLocaleString()} cr
          </div>
        )}
      </div>

      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-500">
        <span>Low</span>
        <span>
          {min.toLocaleString()} cr · Avg {basePrice.toLocaleString()} cr
        </span>
      </div>
    </div>
  );
};

type MarketFilterOption = 'All' | 'In Hold' | CommodityClass;

export const MarketPanel: React.FC<MarketPanelProps> = ({
  galaxy,
  system,
  player,
  shipStats,
  onBuyCommodity,
  onSellCommodity,
  onManufacture,
  onPlotSystem,
  onOpenShipyard,
  onClose,
}) => {
  const [subTab, setSubTab] = useState<'exchange' | 'ledger' | 'manufacturing'>('exchange');
  const [searchQuery, setSearchQuery] = useState('');
  const [marketFilter, setMarketFilter] = useState<MarketFilterOption>('All');
  const [mfgClassFilter, setMfgClassFilter] = useState<'All' | CommodityClass>('All');
  const [mfgScope, setMfgScope] = useState<'station' | 'all'>('station');

  const [selectedCommodityId, setSelectedCommodityId] = useState<string>(
    () => COMMODITIES.find((c) => c.legal)?.id ?? 'water_ice'
  );
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [hoverTradePreview, setHoverTradePreview] = useState<{
    side: 'buy' | 'sell';
    qty: number;
  } | null>(null);

  const handleImageError = (id: string) => {
    setFailedImages((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  };

  const freeCargo = Math.max(0, shipStats.cargoCapacity - shipStats.cargoUsed);
  const isBlockaded = system.activeEvent?.type === 'Pirate Blockade';
  const localPerks = getFactionPerks(
    system.faction,
    player.reputation[system.faction] ?? 0
  );

  const filteredCommodities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return COMMODITIES.filter((c) => {
      if (!c.legal) return false;
      const matchesName = !q || c.name.toLowerCase().includes(q);
      if (!matchesName) return false;
      if (marketFilter === 'In Hold') {
        return (player.ship.cargo[c.id]?.quantity ?? 0) > 0;
      }
      if (marketFilter !== 'All' && c.category !== marketFilter) {
        return false;
      }
      return true;
    });
  }, [searchQuery, marketFilter, player.ship.cargo]);

  const filteredRecipes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MANUFACTURING_RECIPES.filter((r) => {
      const outDef = COMMODITY_MAP[r.outputId];
      const matchesName = !q || r.outputName.toLowerCase().includes(q);
      const matchesClass =
        mfgClassFilter === 'All' || (outDef && outDef.category === mfgClassFilter);
      const availableHere = system.manufacturingOutputs.includes(r.id);
      return matchesName && matchesClass && (mfgScope === 'all' || availableHere);
    }).sort((a, b) => a.outputName.localeCompare(b.outputName));
  }, [searchQuery, mfgClassFilter, mfgScope, system.manufacturingOutputs]);

  // Active commodity for Pinned Live Commodity Console
  const activeComm =
    COMMODITY_MAP[selectedCommodityId] && COMMODITY_MAP[selectedCommodityId].legal
      ? COMMODITY_MAP[selectedCommodityId]
      : filteredCommodities[0] ?? COMMODITIES.find((c) => c.legal)!;
  const activeEntry = system.market[activeComm.id] ?? {
    price: activeComm.basePrice,
    stock: 0,
    demand: 0,
    supply: 0,
    priceHistory: [activeComm.basePrice, activeComm.basePrice],
  };
  const activeBuyPrice = getAdjustedBuyPrice(activeEntry.price, localPerks);
  const activeSellPrice = getAdjustedSellPrice(activeEntry.price, localPerks);
  const activeHold = player.ship.cargo[activeComm.id];
  const activeHoldQty = activeHold?.quantity ?? 0;
  const activeMaxBuy = Math.min(
    activeEntry.stock,
    freeCargo,
    Math.floor(player.credits / Math.max(1, activeBuyPrice))
  );

  // Hover preview totals in footer of Console
  const previewCost = hoverTradePreview
    ? hoverTradePreview.qty *
      (hoverTradePreview.side === 'buy' ? activeBuyPrice : activeSellPrice)
    : 0;
  const cargoAfterTrade = hoverTradePreview
    ? hoverTradePreview.side === 'buy'
      ? shipStats.cargoUsed + hoverTradePreview.qty
      : Math.max(0, shipStats.cargoUsed - hoverTradePreview.qty)
    : shipStats.cargoUsed;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${system.name} Exchange`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          soundFX.playClick();
          onClose();
        }
      }}
      className="absolute inset-0 z-40 bg-[#0B0B0C]/42 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 lg:p-8"
    >
      <div className="w-full max-w-[1240px] h-full max-h-[820px] bg-[#171719]/78 backdrop-blur-md border border-[#34343A]/85 rounded-xl overflow-hidden flex flex-col shadow-2xl p-4 lg:p-6 gap-4">
        {/* Pirate Blockade Shutdown Banner */}
        {isBlockaded && system.activeEvent && (
          <div className="shrink-0 bg-[#171719]/95 border border-rose-500/50 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-rose-300">
                  Market Shutdown — Pirate Blockade Active
                </div>
                <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
                  All commodity trading and station fabrication bays at {system.name} are
                  suspended while corsair gunships hold the orbital lanes.
                </p>
              </div>
            </div>
            <div className="text-xs font-mono tabular-nums text-rose-300 shrink-0">
              {system.activeEvent.daysRemaining}d remaining
            </div>
          </div>
        )}

        {/* Header & Market Sub-Navigation */}
        <div className="shrink-0 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="text-xs text-zinc-400 flex flex-wrap items-center gap-2">
              <span>{system.economy} Economy</span>
              <span aria-hidden="true">·</span>
              <span>Tech Level {system.techLevel}</span>
              <span aria-hidden="true">·</span>
              <span>{system.security}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-mono ${localPerks.toneClass}`}>
                {localPerks.factionName} ({localPerks.tariffLabel})
              </span>
            </div>
            <h1
              className="text-2xl font-bold text-zinc-50 mt-0.5"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {system.name} Exchange
            </h1>
          </div>

          <div className="flex items-center gap-2 self-start md:self-auto max-w-full">
            <div className="flex items-center gap-1 p-1 bg-[#0B0B0C]/85 backdrop-blur-sm border border-[#26262A] rounded-lg overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => {
                  soundFX.playClick();
                  setSubTab('exchange');
                }}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  subTab === 'exchange'
                    ? 'bg-[#171719] text-zinc-50'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Commodity Exchange
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFX.playClick();
                  setSubTab('ledger');
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  subTab === 'ledger'
                    ? 'bg-[#171719] text-zinc-50'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Trade Ledger</span>
                {!shipStats.hasTradeLedger && <Lock className="w-3 h-3 text-zinc-500" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFX.playClick();
                  setSubTab('manufacturing');
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  subTab === 'manufacturing'
                    ? 'bg-[#171719] text-zinc-50'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Factory className="w-3.5 h-3.5" />
                <span>Manufacturing Bay ({system.manufacturingOutputs.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                soundFX.playClick();
                onClose();
              }}
              className="p-2 rounded-lg bg-[#111113] border border-[#26262A] text-zinc-400 hover:text-zinc-100 hover:border-[#34343A] transition-colors shrink-0"
              aria-label="Return to Galaxy Map"
              title="Return to Galaxy Map"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-Tab: Trade Ledger */}
        {subTab === 'ledger' && (
          <TradeLedgerPanel
            embedded
            galaxy={galaxy}
            player={player}
            hasTradeLedger={shipStats.hasTradeLedger}
            onPlotSystem={onPlotSystem}
            onOpenShipyard={onOpenShipyard}
          />
        )}

        {/* Sub-Tab: Manufacturing Bay */}
        {subTab === 'manufacturing' && (
          <div className="flex-1 min-h-0 flex flex-col gap-3.5">
            <div className="shrink-0 flex flex-wrap items-center gap-2 bg-[#171719]/78 backdrop-blur-sm border border-[#26262A] rounded-xl p-2.5">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter outputs by product name..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#111113] border border-[#26262A] rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-teal-400"
                />
              </div>

              <div className="flex items-center gap-1 p-0.5 bg-[#0B0B0C] border border-[#26262A] rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    soundFX.playClick();
                    setMfgScope('station');
                  }}
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
                    mfgScope === 'station'
                      ? 'bg-[#171719] text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Available Here
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFX.playClick();
                    setMfgScope('all');
                  }}
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
                    mfgScope === 'all'
                      ? 'bg-[#171719] text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  All Outputs
                </button>
              </div>

              <select
                value={mfgClassFilter}
                onChange={(e) => {
                  soundFX.playClick();
                  setMfgClassFilter(e.target.value as 'All' | CommodityClass);
                }}
                aria-label="Filter outputs by commodity class"
                className="shrink-0 bg-[#111113] border border-[#26262A] rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-teal-400 cursor-pointer"
              >
                {CLASS_FILTERS.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls === 'All' ? 'All Classes' : cls}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto bg-[#0B0B0C]/50 border border-[#26262A]/80 rounded-xl p-3">
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredRecipes.map((recipe) => {
                const isLocalSupported = system.manufacturingOutputs.includes(recipe.id);
                const outEntry = system.market[recipe.outputId];
                const outDef = COMMODITY_MAP[recipe.outputId];
                const inputMass = recipe.inputs.reduce((s, i) => s + i.quantity, 0);
                const netCargoDelta = recipe.outputQuantity - inputMass;

                const maxByInputs = Math.min(
                  ...recipe.inputs.map((inp) =>
                    Math.floor(
                      (player.ship.cargo[inp.commodityId]?.quantity ?? 0) / inp.quantity
                    )
                  )
                );
                const unitFee = getAdjustedProcessingFee(recipe.processingFee, localPerks);
                const maxByCredits = Math.floor(player.credits / Math.max(1, unitFee));
                const maxBySpace =
                  netCargoDelta > 0 ? Math.floor(freeCargo / netCargoDelta) : 999;
                const maxBatches = isLocalSupported
                  ? Math.max(0, Math.min(maxByInputs, maxByCredits, maxBySpace))
                  : 0;

                const baseSellSource = outEntry?.price ?? outDef?.basePrice ?? recipe.processingFee;
                const batchRevenue =
                  getAdjustedSellPrice(baseSellSource, localPerks) *
                  recipe.outputQuantity;

                return (
                  <div
                    key={recipe.id}
                    className="bg-[#171719]/78 backdrop-blur-sm border border-[#26262A] rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {outDef && (
                            <CommodityThumbnail
                              commodity={outDef}
                              imageKey={recipe.id}
                              imagePathOverride={recipe.imagePath ?? outDef.imagePath}
                              sizeClass="w-10 h-10 rounded-lg"
                              iconSizeClass="w-5 h-5"
                              failedIds={failedImages}
                              onImageError={handleImageError}
                            />
                          )}
                          <div className="min-w-0">
                            <div className="text-xs text-zinc-500">
                              {outDef?.category} · Yield {recipe.outputQuantity}t / batch
                            </div>
                            <h3
                              className="text-lg font-semibold text-zinc-100 mt-0.5 truncate"
                              style={{ fontFamily: 'var(--font-display)' }}
                            >
                              {recipe.outputName}
                            </h3>
                          </div>
                        </div>

                        <div className="text-right font-mono tabular-nums">
                          <div className="text-sm font-semibold text-amber-400">
                            {batchRevenue.toLocaleString()} cr
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            Local sell / batch
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-zinc-400 leading-relaxed">
                        {recipe.description}
                      </p>

                      <div className="pt-2 border-t border-[#26262A]/80 space-y-1.5">
                        <div className="text-[11px] text-zinc-500">
                          Required Cargo Inputs &amp; Fee
                        </div>
                        {recipe.inputs.map((inp) => {
                          const cDef = COMMODITY_MAP[inp.commodityId];
                          const owned = player.ship.cargo[inp.commodityId]?.quantity ?? 0;
                          const enough = owned >= inp.quantity;
                          return (
                            <div
                              key={inp.commodityId}
                              className="flex items-center justify-between text-xs font-mono tabular-nums"
                            >
                              <span className="font-sans text-zinc-300">
                                {cDef?.name ?? inp.commodityId}
                              </span>
                              <span className={enough ? 'text-emerald-400' : 'text-zinc-400'}>
                                {owned}t / {inp.quantity}t needed
                              </span>
                            </div>
                          );
                        })}
                        <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                          <span className="font-sans text-zinc-400">Fabrication Fee</span>
                          <span className="text-zinc-200">
                            {unitFee.toLocaleString()} cr
                            {unitFee < recipe.processingFee && (
                              <span className="text-emerald-400 ml-1">
                                (Grant)
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#26262A]/80 flex items-center justify-between gap-3">
                      {isLocalSupported ? (
                        <>
                          <span
                            className={`text-xs font-medium ${
                              isBlockaded ? 'text-rose-400' : 'text-emerald-400'
                            }`}
                          >
                            {isBlockaded ? 'Suspended (Blockade)' : 'Bay Online'}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBlockaded || maxBatches < 1}
                              onClick={() => onManufacture(recipe, 1)}
                              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-400 text-zinc-950 hover:bg-amber-300 disabled:bg-[#111113] disabled:text-zinc-500 disabled:cursor-not-allowed transition-colors"
                            >
                              Produce 1 Batch
                            </button>
                            {!isBlockaded && maxBatches > 1 && (
                              <button
                                type="button"
                                onClick={() => onManufacture(recipe, maxBatches)}
                                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#111113] border border-[#26262A] hover:border-[#34343A] text-zinc-200 hover:bg-[#171719] transition-colors font-mono tabular-nums"
                              >
                                Max ({maxBatches})
                              </button>
                            )}
                          </div>
                        </>
                      ) : (
                        <div className="text-xs text-zinc-500">
                          Requires {recipe.requiredEconomies.join(' / ')} · Tech{' '}
                          {recipe.minTechLevel}+
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {filteredRecipes.length === 0 && (
                <div className="col-span-full bg-[#171719]/95 border border-[#26262A] rounded-xl p-10 text-center text-sm text-zinc-500">
                  No manufacturing outputs available at this station matching your filter.
                  Switch to &ldquo;All Outputs&rdquo; to inspect galactic recipes.
                </div>
              )}
              </div>
            </div>
          </div>
        )}

        {/* Sub-Tab: Commodity Exchange (2-Column Workspace) */}
        {subTab === 'exchange' && (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-5">
            {/* Left Column: Filters + Scrollable Commodity List */}
            <div className="lg:col-span-7 xl:col-span-8 flex flex-col min-h-0 gap-3">
              {/* Search & Single Filter Dropdown (Right Side of Search) */}
              <div className="shrink-0 flex items-center gap-2 bg-[#171719]/78 backdrop-blur-sm border border-[#26262A] rounded-xl p-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter commodities by name..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#111113] border border-[#26262A] rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-teal-400"
                  />
                </div>

                <select
                  value={marketFilter}
                  onChange={(e) => {
                    soundFX.playClick();
                    setMarketFilter(e.target.value as MarketFilterOption);
                  }}
                  aria-label="Filter commodities by category or cargo hold"
                  className="shrink-0 bg-[#111113] border border-[#26262A] rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-teal-400 cursor-pointer"
                >
                  <option value="All">All Classes</option>
                  <option value="In Hold">In Cargo Hold</option>
                  {CLASS_FILTERS.filter((cls) => cls !== 'All').map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>

              {/* Scrollable Commodity Rows Box */}
              <div className="flex-1 min-h-0 overflow-y-auto bg-[#0B0B0C]/42 backdrop-blur-[2px] border border-[#26262A]/80 rounded-xl p-2 space-y-1.5">
                {filteredCommodities.map((comm) => {
                  const entry = system.market[comm.id] ?? {
                    price: comm.basePrice,
                    stock: 0,
                    demand: 0,
                    supply: 0,
                    priceHistory: [comm.basePrice, comm.basePrice],
                  };
                  const buyPrice = getAdjustedBuyPrice(entry.price, localPerks);
                  const sellPrice = getAdjustedSellPrice(entry.price, localPerks);
                  const hold = player.ship.cargo[comm.id];
                  const holdQty = hold?.quantity ?? 0;
                  const deltaFromBase = Math.round(
                    ((buyPrice - comm.basePrice) / comm.basePrice) * 100
                  );
                  const isSelected = activeComm.id === comm.id;
                  const vis = getCommodityVisual(comm);

                  const badgeStyle =
                    deltaFromBase <= -12
                      ? 'bg-emerald-500/20 border-emerald-400/35 text-emerald-300'
                      : deltaFromBase >= 12
                      ? 'bg-amber-500/20 border-amber-400/35 text-amber-300'
                      : 'bg-[#111113]/90 border-[#26262A]/70 text-zinc-300';

                  return (
                    <button
                      key={comm.id}
                      type="button"
                      onClick={() => {
                        soundFX.playClick();
                        setSelectedCommodityId(comm.id);
                      }}
                      className={`w-full text-left rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors relative overflow-hidden ${
                        isSelected
                          ? 'bg-[#111113]/95 border-teal-400/80 shadow-[0_0_20px_rgba(45,212,191,0.14)]'
                          : 'bg-[#171719]/76 border-[#26262A]/90 hover:bg-[#111113]/85 hover:border-[#34343A]'
                      }`}
                    >
                      {/* Subtle left category accent strip */}
                      <span
                        aria-hidden="true"
                        className={`absolute left-0 inset-y-0 w-1 ${vis.barClass} ${
                          isSelected ? 'opacity-100' : 'opacity-65'
                        }`}
                      />

                      <div className="flex items-center gap-3 min-w-0 pl-1">
                        <CommodityThumbnail
                          commodity={comm}
                          sizeClass="w-9 h-9 rounded-lg"
                          iconSizeClass="w-4 h-4"
                          failedIds={failedImages}
                          onImageError={handleImageError}
                        />

                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-zinc-100 truncate">
                            {comm.name}
                          </div>
                          <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                            <span>{comm.category}</span>
                            {holdQty > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-teal-300 font-mono tabular-nums font-medium">
                                  {holdQty}t in hold
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 sm:gap-6 shrink-0 font-mono tabular-nums">
                        <span className="text-xs sm:text-sm text-zinc-300 w-12 text-right">
                          {entry.stock}t
                        </span>

                        <div className="w-20 text-right">
                          <div className="text-sm sm:text-base font-bold text-zinc-100 leading-tight">
                            {buyPrice.toLocaleString()} cr
                          </div>
                          {sellPrice !== buyPrice && (
                            <div className="text-[10px] text-zinc-500 leading-tight">
                              Sell {sellPrice.toLocaleString()}
                            </div>
                          )}
                        </div>

                        <span
                          className={`text-xs font-semibold px-2.5 py-0.5 rounded-md border w-14 text-center ${badgeStyle}`}
                        >
                          {deltaFromBase > 0 ? `+${deltaFromBase}%` : `${deltaFromBase}%`}
                        </span>
                      </div>
                    </button>
                  );
                })}

                {filteredCommodities.length === 0 && (
                  <div className="bg-[#171719]/92 border border-[#26262A] rounded-xl py-12 text-center text-sm text-zinc-500">
                    No commodities match your current filter.
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Live Commodity Console */}
            <aside className="lg:col-span-5 xl:col-span-4 min-h-0 flex flex-col">
              <div className="bg-[#171719]/78 backdrop-blur-sm border border-[#26262A] rounded-xl overflow-hidden shadow-2xl max-h-full overflow-y-auto">
                {/* Console Header */}
                <div className="px-5 py-3 bg-[#171719]/95 border-b border-[#26262A] flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-200">
                    Live Commodity Console
                  </span>
                </div>

                <div className="p-5 space-y-5">
                {/* Commodity Identity */}
                <div className="space-y-3">
                  <div className="flex items-center gap-3.5">
                    <CommodityThumbnail
                      commodity={activeComm}
                      sizeClass="w-14 h-14 rounded-xl"
                      iconSizeClass="w-7 h-7"
                      failedIds={failedImages}
                      onImageError={handleImageError}
                    />
                    <div className="min-w-0">
                      <h2
                        className="text-2xl font-bold text-zinc-50 truncate"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        {activeComm.name}
                      </h2>
                      <div className="mt-1">
                        <span className="inline-block px-2 py-0.5 text-[11px] font-medium rounded bg-[#111113]/90 border border-[#26262A] text-zinc-300">
                          {activeComm.category}
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {activeComm.description}
                  </p>
                </div>

                {/* Smooth Bezier Area Chart */}
                <ConsolePriceChart
                  values={activeEntry.priceHistory}
                  basePrice={activeComm.basePrice}
                  commodityId={activeComm.id}
                />

                {/* 4-Column Stat Readout */}
                <div className="grid grid-cols-4 border border-[#26262A] rounded-lg divide-x divide-[#26262A] bg-[#111113]/70 text-center">
                  <div className="py-2.5 px-1.5">
                    <div className="text-[11px] text-zinc-400">Buy / Sell</div>
                    <div className="text-sm font-bold font-mono tabular-nums text-zinc-100 mt-0.5">
                      {activeBuyPrice.toLocaleString()}
                      {activeSellPrice !== activeBuyPrice && (
                        <span className="text-[11px] font-medium text-emerald-400">
                          /{activeSellPrice.toLocaleString()}
                        </span>
                      )}{' '}
                      cr
                    </div>
                  </div>
                  <div className="py-2.5 px-1.5">
                    <div className="text-[11px] text-zinc-400">Galactic Avg.</div>
                    <div className="text-sm font-bold font-mono tabular-nums text-zinc-100 mt-0.5">
                      {activeComm.basePrice.toLocaleString()} cr
                    </div>
                  </div>
                  <div className="py-2.5 px-1.5">
                    <div className="text-[11px] text-zinc-400">Station Stock</div>
                    <div className="text-sm font-bold font-mono tabular-nums text-zinc-100 mt-0.5">
                      {activeEntry.stock}t
                    </div>
                  </div>
                  <div className="py-2.5 px-1.5">
                    <div className="text-[11px] text-zinc-400">In Cargo Hold</div>
                    <div className="text-sm font-bold font-mono tabular-nums text-zinc-100 mt-0.5">
                      {activeHoldQty}t
                    </div>
                  </div>
                </div>

                {/* Instant Buy & Sell Action Row */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    {[1, 5, 25].map((amt) => (
                      <button
                        key={`console_buy_${amt}`}
                        type="button"
                        disabled={isBlockaded || activeMaxBuy < amt}
                        onMouseEnter={() =>
                          setHoverTradePreview({ side: 'buy', qty: amt })
                        }
                        onMouseLeave={() => setHoverTradePreview(null)}
                        onClick={() => onBuyCommodity(activeComm.id, amt)}
                        className="px-3 py-2 text-xs font-mono font-semibold rounded-lg bg-[#111113] border border-[#26262A] text-zinc-100 hover:border-amber-400/70 hover:bg-[#171719] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                      >
                        +{amt}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={isBlockaded || activeMaxBuy <= 0}
                      onMouseEnter={() =>
                        setHoverTradePreview({ side: 'buy', qty: activeMaxBuy })
                      }
                      onMouseLeave={() => setHoverTradePreview(null)}
                      onClick={() => onBuyCommodity(activeComm.id, activeMaxBuy)}
                      className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400/15 border border-amber-400/60 text-amber-200 hover:bg-amber-400/25 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                    >
                      Max
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {[1, 5].map((amt) => (
                      <button
                        key={`console_sell_${amt}`}
                        type="button"
                        disabled={isBlockaded || activeHoldQty < amt}
                        onMouseEnter={() =>
                          setHoverTradePreview({ side: 'sell', qty: amt })
                        }
                        onMouseLeave={() => setHoverTradePreview(null)}
                        onClick={() => onSellCommodity(activeComm.id, amt)}
                        className="px-3 py-2 text-xs font-mono font-semibold rounded-lg bg-[#111113] border border-[#26262A] text-zinc-100 hover:border-emerald-400/70 hover:bg-[#171719] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                      >
                        -{amt}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={isBlockaded || activeHoldQty <= 0}
                      onMouseEnter={() =>
                        setHoverTradePreview({ side: 'sell', qty: activeHoldQty })
                      }
                      onMouseLeave={() => setHoverTradePreview(null)}
                      onClick={() => onSellCommodity(activeComm.id, activeHoldQty)}
                      className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                    >
                      Sell All
                    </button>
                  </div>
                </div>
              </div>

              {/* Console Footer Readout */}
              <div className="px-5 py-3 bg-[#171719]/95 border-t border-[#26262A] flex items-center justify-between gap-3 text-xs font-mono tabular-nums">
                <div>
                  {hoverTradePreview ? (
                    hoverTradePreview.side === 'buy' ? (
                      <span className="text-zinc-400 font-sans">
                        Total Cost:{' '}
                        <span className="font-mono font-semibold text-zinc-100">
                          {previewCost.toLocaleString()} cr
                        </span>
                      </span>
                    ) : (
                      <span className="text-zinc-400 font-sans">
                        Net Proceeds:{' '}
                        <span className="font-mono font-semibold text-emerald-400">
                          +{previewCost.toLocaleString()} cr
                        </span>
                      </span>
                    )
                  ) : (
                    <span className="text-zinc-400 font-sans">
                      Max Buy:{' '}
                      <span className="font-mono font-semibold text-zinc-100">
                        {activeMaxBuy}t
                      </span>
                    </span>
                  )}
                </div>

                <div className="text-zinc-400 font-sans">
                  {hoverTradePreview ? 'Cargo Hold after trade: ' : 'Cargo Hold: '}
                  <span className="font-mono font-semibold text-zinc-100">
                    {cargoAfterTrade}/{shipStats.cargoCapacity}t
                  </span>
                  {shipStats.charterCargoUsed > 0 && (
                    <span className="font-mono text-[11px] text-amber-300 ml-1">
                      ({shipStats.charterCargoUsed}t charter)
                    </span>
                  )}
                </div>
              </div>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};
