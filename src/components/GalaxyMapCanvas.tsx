import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  ZoomIn,
  ZoomOut,
  Crosshair,
  Navigation,
  Store,
  AlertTriangle,
  Anchor,
  Factory,
  Filter,
  ClipboardList,
  Clock,
  BookOpen,
  Radio,
  MapPin,
  Layers,
} from 'lucide-react';
import {
  COMMODITY_MAP,
  FACTIONS,
  MANUFACTURING_RECIPES,
  SPECTRAL_COLORS,
} from '../data/commodities';
import {
  ComputedShipStats,
  RoutePlan,
  findShortestRoute,
} from '../engine/economyEngine';
import {
  getBorderTransition,
  getFactionPerks,
  isFrontierBorderSystem,
} from '../engine/factionEngine';
import {
  EconomyType,
  FactionId,
  GalaxyState,
  PlayerState,
  StarSystem,
  TravelAnimationState,
} from '../types/game';
import { formatGameDate, formatGameDateWithDay } from '../utils/date';
import { drawShipSprite, subscribeShipSprites } from '../utils/shipSprite';
import { soundFX } from '../utils/sound';

interface GalaxyMapCanvasProps {
  galaxy: GalaxyState;
  player: PlayerState;
  shipStats: ComputedShipStats;
  selectedSystemId: string;
  onSelectSystem: (systemId: string) => void;
  onJumpToSystem: (route: RoutePlan) => void;
  onOpenMarket: () => void;
  onOpenSpaceport: () => void;
  onOpenContracts?: () => void;
  travelAnim: TravelAnimationState | null;
}

interface WireTickerItem {
  id: string;
  tag: string;
  text: string;
  tone: 'alert' | 'boom' | 'log';
}

const ECONOMY_FILTERS: ('All' | EconomyType)[] = [
  'All',
  'Mining',
  'Agricultural',
  'Refinery',
  'Industrial',
  'High-Tech',
  'Trade Hub',
  'Frontier',
];

export const GalaxyMapCanvas: React.FC<GalaxyMapCanvasProps> = ({
  galaxy,
  player,
  shipStats,
  selectedSystemId,
  onSelectSystem,
  onJumpToSystem,
  onOpenMarket,
  onOpenSpaceport,
  onOpenContracts,
  travelAnim,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [economyFilter, setEconomyFilter] = useState<'All' | EconomyType>('All');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0, moved: false });
  const [hoveredSystemId, setHoveredSystemId] = useState<string | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 900, height: 640 });
  const [spriteTick, setSpriteTick] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const [showTerritories, setShowTerritories] = useState(true);
  const filterDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        filterDropdownRef.current &&
        !filterDropdownRef.current.contains(e.target as Node)
      ) {
        setFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    return subscribeShipSprites(() => setSpriteTick((t) => t + 1));
  }, []);

  // Measure container & center camera on player ship before first paint
  useLayoutEffect(() => {
    const el = containerRef.current;
    const curr = galaxy.systems[player.currentSystemId];
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width));
    const h = Math.max(320, Math.round(rect.height));
    setCanvasSize({ width: w, height: h });
    if (curr) {
      setPan({
        x: w / 2 - curr.x,
        y: h / 2 - curr.y,
      });
    }
  }, []);

  // Resize observer for crisp HiDPI canvas without feedback jitter
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(320, Math.round(entry.contentRect.width));
        const h = Math.max(320, Math.round(entry.contentRect.height));
        setCanvasSize((prev) =>
          prev.width === w && prev.height === h ? prev : { width: w, height: h }
        );
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const filteredIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const set = new Set<string>();
    for (const id of galaxy.systemOrder) {
      const sys = galaxy.systems[id];
      const matchesName = !q || sys.name.toLowerCase().includes(q);
      const matchesEcon =
        economyFilter === 'All' || sys.economy === economyFilter;
      if (matchesName && matchesEcon) {
        set.add(id);
      }
    }
    return set;
  }, [galaxy, searchQuery, economyFilter]);

  const plannedRoute = useMemo(() => {
    return findShortestRoute(
      galaxy.systems,
      player.currentSystemId,
      selectedSystemId,
      shipStats.jumpEfficiency
    );
  }, [galaxy.systems, player.currentSystemId, selectedSystemId, shipStats.jumpEfficiency]);

  // Memoize faction territory cluster centroids & same-faction lane bridges
  const territoryOverlay = useMemo(() => {
    const visited = new Set<string>();
    const clusters: {
      faction: FactionId;
      nodes: StarSystem[];
      cx: number;
      cy: number;
    }[] = [];

    for (const id of galaxy.systemOrder) {
      if (visited.has(id)) continue;
      const start = galaxy.systems[id];
      if (!start) continue;

      const queue = [start];
      visited.add(id);
      const nodes: StarSystem[] = [];

      while (queue.length > 0) {
        const curr = queue.shift()!;
        nodes.push(curr);
        for (const nId of curr.neighbors) {
          if (visited.has(nId)) continue;
          const nb = galaxy.systems[nId];
          if (nb && nb.faction === start.faction) {
            visited.add(nId);
            queue.push(nb);
          }
        }
      }

      const cx = nodes.reduce((s, n) => s + n.x, 0) / nodes.length;
      const cy = nodes.reduce((s, n) => s + n.y, 0) / nodes.length;
      clusters.push({ faction: start.faction, nodes, cx, cy });
    }

    // Track largest cluster per faction for sector watermark placement
    const largestByFaction = new Map<FactionId, (typeof clusters)[number]>();
    for (const cl of clusters) {
      const prev = largestByFaction.get(cl.faction);
      if (!prev || cl.nodes.length > prev.nodes.length) {
        largestByFaction.set(cl.faction, cl);
      }
    }

    return {
      clusters,
      labels: Array.from(largestByFaction.values()).filter((c) => c.nodes.length >= 2),
    };
  }, [galaxy.systemOrder, galaxy.systems]);

  // Background stars memoized per seed
  const bgStars = useMemo(() => {
    const stars: { x: number; y: number; r: number; a: number }[] = [];
    let s = 1337;
    for (let i = 0; i < 240; i++) {
      s = (s * 16807) % 2147483647;
      const x = (s % 2200) - 300;
      s = (s * 16807) % 2147483647;
      const y = (s % 1600) - 300;
      s = (s * 16807) % 2147483647;
      const r = 0.6 + ((s % 10) / 10) * 1.1;
      const a = 0.15 + ((s % 10) / 10) * 0.45;
      stars.push({ x, y, r, a });
    }
    return stars;
  }, [galaxy.seed]);

  // Render 2D Galaxy Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const targetWidth = Math.round(canvasSize.width * dpr);
    const targetHeight = Math.round(canvasSize.height * dpr);
    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Deep Space Backdrop (light wash over animated CSS starfield)
    ctx.clearRect(0, 0, canvasSize.width, canvasSize.height);
    ctx.fillStyle = 'rgba(11, 11, 12, 0.22)';
    ctx.fillRect(0, 0, canvasSize.width, canvasSize.height);

    // World Transform
    ctx.save();
    ctx.translate(pan.x, pan.y);
    ctx.scale(zoom, zoom);

    // Subtle Sector Grid
    ctx.strokeStyle = 'rgba(38, 38, 42, 0.4)';
    ctx.lineWidth = 1 / zoom;
    for (let gx = 0; gx <= 1600; gx += 160) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, 1100);
      ctx.stroke();
    }
    for (let gy = 0; gy <= 1100; gy += 160) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(1600, gy);
      ctx.stroke();
    }

    // Starfield
    for (const st of bgStars) {
      ctx.fillStyle = `rgba(226, 232, 240, ${st.a})`;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r / Math.sqrt(zoom), 0, Math.PI * 2);
      ctx.fill();
    }

    // Faction Territory Influence Layer (Starsector-style soft sovereignty regions)
    if (showTerritories) {
      ctx.save();
      for (const id of galaxy.systemOrder) {
        const sys = galaxy.systems[id];
        if (!sys) continue;
        const facColor = FACTIONS[sys.faction].color;
        const tGrad = ctx.createRadialGradient(sys.x, sys.y, 8, sys.x, sys.y, 92);
        tGrad.addColorStop(0, `${facColor}24`);
        tGrad.addColorStop(0.52, `${facColor}10`);
        tGrad.addColorStop(1, `${facColor}00`);
        ctx.fillStyle = tGrad;
        ctx.beginPath();
        ctx.arc(sys.x, sys.y, 92, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft territory bridges along same-faction hyperlanes
      const drawnTerrEdges = new Set<string>();
      ctx.lineCap = 'round';
      ctx.lineWidth = 44;
      for (const id of galaxy.systemOrder) {
        const sys = galaxy.systems[id];
        for (const nId of sys.neighbors) {
          const key = id < nId ? `${id}-${nId}` : `${nId}-${id}`;
          if (drawnTerrEdges.has(key)) continue;
          drawnTerrEdges.add(key);
          const neighbor = galaxy.systems[nId];
          if (!neighbor || neighbor.faction !== sys.faction) continue;
          ctx.strokeStyle = `${FACTIONS[sys.faction].color}0B`;
          ctx.beginPath();
          ctx.moveTo(sys.x, sys.y);
          ctx.lineTo(neighbor.x, neighbor.y);
          ctx.stroke();
        }
      }

      // Subtle territory sector labels on major clusters
      ctx.textAlign = 'center';
      ctx.font = `700 ${Math.max(10, Math.round(11 / Math.pow(zoom, 0.35)))}px "Plus Jakarta Sans", sans-serif`;
      for (const cluster of territoryOverlay.labels) {
        const fac = FACTIONS[cluster.faction];
        ctx.fillStyle = `${fac.color}4A`;
        ctx.fillText(fac.name.toUpperCase(), cluster.cx, cluster.cy - 44);
      }
      ctx.restore();
    }

    // Hyperlanes (with cross-faction border markers)
    const drawnEdges = new Set<string>();
    for (const id of galaxy.systemOrder) {
      const sys = galaxy.systems[id];
      for (const nId of sys.neighbors) {
        const key = id < nId ? `${id}-${nId}` : `${nId}-${id}`;
        if (drawnEdges.has(key)) continue;
        drawnEdges.add(key);
        const neighbor = galaxy.systems[nId];
        if (!neighbor) continue;

        const isBorderLane = sys.faction !== neighbor.faction;
        if (isBorderLane && showTerritories) {
          ctx.save();
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.34)';
          ctx.lineWidth = 1.4 / zoom;
          ctx.setLineDash([5 / zoom, 4 / zoom]);
          ctx.beginPath();
          ctx.moveTo(sys.x, sys.y);
          ctx.lineTo(neighbor.x, neighbor.y);
          ctx.stroke();
          ctx.restore();

          // Crisp perpendicular border checkpoint tick at midpoint
          const mx = (sys.x + neighbor.x) / 2;
          const my = (sys.y + neighbor.y) / 2;
          const dx = neighbor.x - sys.x;
          const dy = neighbor.y - sys.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = (-dy / len) * (5 / zoom);
          const ny = (dx / len) * (5 / zoom);
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
          ctx.lineWidth = 1.3 / zoom;
          ctx.beginPath();
          ctx.moveTo(mx - nx, my - ny);
          ctx.lineTo(mx + nx, my + ny);
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(82, 82, 91, 0.4)';
          ctx.lineWidth = 1.4 / zoom;
          ctx.beginPath();
          ctx.moveTo(sys.x, sys.y);
          ctx.lineTo(neighbor.x, neighbor.y);
          ctx.stroke();
        }
      }
    }

    // Highlight Planned Route
    if (plannedRoute.path.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2.6 / zoom;
      ctx.setLineDash([7 / zoom, 5 / zoom]);
      ctx.beginPath();
      for (let i = 0; i < plannedRoute.path.length; i++) {
        const node = galaxy.systems[plannedRoute.path[i]];
        if (!node) continue;
        if (i === 0) ctx.moveTo(node.x, node.y);
        else ctx.lineTo(node.x, node.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Star Systems
    for (const id of galaxy.systemOrder) {
      const sys = galaxy.systems[id];
      const spec = SPECTRAL_COLORS[sys.spectralClass];
      const faction = FACTIONS[sys.faction];
      const isFiltered = filteredIds.has(id);
      const isSelected = id === selectedSystemId;
      const isCurrent = id === player.currentSystemId;
      const isHovered = id === hoveredSystemId;
      const hasContractDest = player.activeContracts.some(
        (c) => c.status === 'Active' && c.destinationSystemId === id
      );

      ctx.save();
      ctx.globalAlpha = isFiltered ? 1 : 0.22;

      // Faction Territory Halo
      ctx.fillStyle = `${faction.color}14`;
      ctx.beginPath();
      ctx.arc(sys.x, sys.y, 26, 0, Math.PI * 2);
      ctx.fill();

      // Star Glow
      const grad = ctx.createRadialGradient(sys.x, sys.y, 1, sys.x, sys.y, 16);
      grad.addColorStop(0, spec.core);
      grad.addColorStop(0.45, spec.glow);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sys.x, sys.y, 16, 0, Math.PI * 2);
      ctx.fill();

      // Star Core
      ctx.fillStyle = spec.core;
      ctx.beginPath();
      ctx.arc(sys.x, sys.y, isCurrent || isSelected ? 5.5 : 4.2, 0, Math.PI * 2);
      ctx.fill();

      // Faction Outer Ring
      ctx.strokeStyle = faction.color;
      ctx.lineWidth = (isSelected ? 2.2 : 1.2) / zoom;
      ctx.beginPath();
      ctx.arc(sys.x, sys.y, 9.5, 0, Math.PI * 2);
      ctx.stroke();

      // Active Event Ring
      if (sys.activeEvent) {
        const isBlockade = sys.activeEvent.type === 'Pirate Blockade';
        const isSkirmish = sys.activeEvent.type === 'Border Skirmish';
        ctx.save();
        ctx.strokeStyle = isBlockade
          ? '#FB7185'
          : isSkirmish
          ? '#F97316'
          : '#F59E0B';
        ctx.lineWidth = (isBlockade || isSkirmish ? 1.8 : 1.4) / zoom;
        if (isBlockade) {
          ctx.setLineDash([4 / zoom, 3 / zoom]);
        } else if (isSkirmish) {
          ctx.setLineDash([7 / zoom, 3 / zoom]);
        }
        ctx.beginPath();
        ctx.arc(sys.x, sys.y, 13.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Contract Destination Marker
      if (hasContractDest) {
        ctx.strokeStyle = '#10B981';
        ctx.lineWidth = 1.6 / zoom;
        ctx.strokeRect(sys.x - 13, sys.y - 13, 26, 26);
      }

      // Selection Reticle
      if (isSelected || isHovered) {
        ctx.strokeStyle = isSelected ? '#F59E0B' : '#94A3B8';
        ctx.lineWidth = 1.6 / zoom;
        ctx.beginPath();
        ctx.arc(sys.x, sys.y, 16, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Labels
      const fontSize = Math.max(10, Math.round(11.5 / Math.pow(zoom, 0.25)));
      ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = isSelected || isCurrent ? '#FAFAFA' : '#CBD5E1';
      ctx.fillText(sys.name, sys.x, sys.y + 23);

      if (zoom >= 0.9 || isSelected || isHovered || isCurrent) {
        ctx.font = `500 ${Math.max(9, fontSize - 2)}px "JetBrains Mono", monospace`;
        ctx.fillStyle = '#71717A';
        ctx.fillText(sys.economy, sys.x, sys.y + 35);
      }

      ctx.restore();
    }

    // Player Ship Sprite (static orbiting current system or animated along hyperlane)
    let shipX = galaxy.systems[player.currentSystemId]?.x ?? 0;
    let shipY = galaxy.systems[player.currentSystemId]?.y ?? 0;
    let shipAngle = -Math.PI / 4;
    const isMoving = Boolean(travelAnim && travelAnim.path.length > 1);

    if (travelAnim && travelAnim.path.length > 1) {
      const fromNode = galaxy.systems[travelAnim.path[travelAnim.currentHopIndex]];
      const toNode = galaxy.systems[travelAnim.path[travelAnim.currentHopIndex + 1]];
      if (fromNode && toNode) {
        shipX = fromNode.x + (toNode.x - fromNode.x) * travelAnim.progress;
        shipY = fromNode.y + (toNode.y - fromNode.y) * travelAnim.progress;
        shipAngle = Math.atan2(toNode.y - fromNode.y, toNode.x - fromNode.x);
      }
    }

    const spriteScale = 1 / Math.pow(zoom, 0.55);
    const dockedOffset = isMoving ? 0 : 28 / Math.pow(zoom, 0.55);
    drawShipSprite(
      ctx,
      player.ship.classId,
      shipX,
      shipY - dockedOffset,
      shipAngle,
      spriteScale,
      isMoving,
      travelAnim?.progress ?? 0,
      shipStats.imagePath
    );

    ctx.restore();
  }, [
    canvasSize,
    galaxy,
    pan,
    zoom,
    selectedSystemId,
    hoveredSystemId,
    player.currentSystemId,
    player.ship.classId,
    shipStats.imagePath,
    player.activeContracts,
    plannedRoute,
    filteredIds,
    bgStars,
    travelAnim,
    spriteTick,
    showTerritories,
    territoryOverlay,
  ]);

  const screenToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - pan.x) / zoom,
      y: (sy - pan.y) / zoom,
    };
  };

  const findSystemAt = (wx: number, wy: number): string | null => {
    let bestId: string | null = null;
    let bestDist = 22 / zoom;
    for (const id of galaxy.systemOrder) {
      const sys = galaxy.systems[id];
      const d = Math.hypot(sys.x - wx, sys.y - wy);
      if (d < bestDist) {
        bestDist = d;
        bestId = id;
      }
    }
    return bestId;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isDragging) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      if (Math.hypot(dx, dy) > 4) {
        dragStartRef.current.moved = true;
      }
      setPan({
        x: dragStartRef.current.panX + dx,
        y: dragStartRef.current.panY + dy,
      });
      return;
    }

    const world = screenToWorld(e.clientX, e.clientY);
    const hit = findSystemAt(world.x, world.y);
    setHoveredSystemId(hit);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStartRef.current.moved) {
      const world = screenToWorld(e.clientX, e.clientY);
      const hit = findSystemAt(world.x, world.y);
      if (hit) {
        soundFX.playClick();
        onSelectSystem(hit);
      }
    }
    setIsDragging(false);
  };

  const wheelZoomRef = useRef({ zoom, pan });
  wheelZoomRef.current = { zoom, pan };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { zoom: currZoom, pan: currPan } = wheelZoomRef.current;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const nextZoom = Math.max(0.55, Math.min(2.4, currZoom * factor));
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const wx = (mx - currPan.x) / currZoom;
      const wy = (my - currPan.y) / currZoom;
      setZoom(nextZoom);
      setPan({
        x: mx - wx * nextZoom,
        y: my - wy * nextZoom,
      });
    };
    canvas.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onNativeWheel);
  }, []);

  const centerOnShip = () => {
    soundFX.playClick();
    const curr = galaxy.systems[player.currentSystemId];
    if (!curr) return;
    setZoom(1);
    setPan({
      x: canvasSize.width / 2 - curr.x,
      y: canvasSize.height / 2 - curr.y,
    });
  };

  const selectedSys: StarSystem =
    galaxy.systems[selectedSystemId] ?? galaxy.systems[player.currentSystemId];
  const isDockedHere = selectedSys.id === player.currentSystemId;
  const selectedIntel = player.intelCache[selectedSys.id];
  const canAffordFuel = player.ship.fuel >= plannedRoute.totalFuel;
  const selectedPerks = getFactionPerks(
    selectedSys.faction,
    player.reputation[selectedSys.faction] ?? 0
  );
  const isSelectedBorderNode = isFrontierBorderSystem(selectedSys, galaxy.systems);
  const routeCrossesBorder = useMemo(() => {
    if (plannedRoute.path.length < 2) return false;
    for (let i = 0; i < plannedRoute.path.length - 1; i++) {
      const a = galaxy.systems[plannedRoute.path[i]];
      const b = galaxy.systems[plannedRoute.path[i + 1]];
      if (a && b && getBorderTransition(a, b, galaxy.systems).isCrossBorder) {
        return true;
      }
    }
    return false;
  }, [plannedRoute.path, galaxy.systems]);

  // Highlight top cheap & expensive goods in intel
  const intelDeals = useMemo(() => {
    if (!selectedIntel) return null;
    const list = Object.entries(selectedIntel.prices)
      .map(([cid, price]) => {
        const def = COMMODITY_MAP[cid];
        if (!def) return null;
        const deltaPct = Math.round(((price - def.basePrice) / def.basePrice) * 100);
        return { cid, name: def.name, price, deltaPct, stock: selectedIntel.stocks[cid] ?? 0 };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
    const bargains = [...list].sort((a, b) => a.deltaPct - b.deltaPct).slice(0, 3);
    const shortages = [...list].sort((a, b) => b.deltaPct - a.deltaPct).slice(0, 3);
    return { bargains, shortages, day: selectedIntel.day };
  }, [selectedIntel]);

  const localMfgNames = selectedSys.manufacturingOutputs
    .map((rid) => MANUFACTURING_RECIPES.find((r) => r.id === rid)?.outputName)
    .filter(Boolean) as string[];

  const activeContracts = useMemo(
    () => player.activeContracts.filter((c) => c.status === 'Active'),
    [player.activeContracts]
  );

  // Build live Galactic Wire ticker items from active sector events + recent logs
  const tickerItems = useMemo<WireTickerItem[]>(() => {
    const items: WireTickerItem[] = [];

    const eventSystems = galaxy.systemOrder
      .map((id) => galaxy.systems[id])
      .filter((sys) => Boolean(sys?.activeEvent));

    for (const sys of eventSystems.slice(0, 8)) {
      const ev = sys.activeEvent!;
      const isAlert =
        ev.type === 'Pirate Blockade' ||
        ev.type === 'Famine' ||
        ev.type === 'Solar Storm' ||
        ev.type === 'Solar Flare' ||
        ev.type === 'Smuggler Crackdown';
      items.push({
        id: `ev-${sys.id}`,
        tag: `${sys.name} · ${ev.type}`,
        text: `${ev.description} (${ev.daysRemaining}d left)`,
        tone: isAlert ? 'alert' : 'boom',
      });
    }

    for (const log of galaxy.logs.slice(0, 8)) {
      items.push({
        id: `log-${log.id}`,
        tag: formatGameDate(log.day),
        text: log.message,
        tone: 'log',
      });
    }

    if (items.length < 3) {
      const currentSysName =
        galaxy.systems[player.currentSystemId]?.name ?? 'Sector Hub';
      items.push({
        id: 'wire-status',
        tag: `${currentSysName} Wire`,
        text: `${galaxy.systemOrder.length} systems monitored across frontier trade lanes.`,
        tone: 'log',
      });
    }

    return items;
  }, [galaxy.systemOrder, galaxy.systems, galaxy.logs, player.currentSystemId]);

  const tickerDurationSec = Math.max(24, tickerItems.length * 8);

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
      {/* Left / Main Interactive Canvas Stage */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
        {/* Canvas Container */}
        <div
          ref={containerRef}
          className="flex-1 relative min-h-[240px] lg:min-h-0 bg-transparent overflow-hidden"
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => {
              setIsDragging(false);
              setHoveredSystemId(null);
            }}
            className={`absolute inset-0 w-full h-full block ${
              hoveredSystemId
                ? 'cursor-pointer'
                : isDragging
                ? 'cursor-grabbing'
                : 'cursor-crosshair'
            }`}
          />

          {/* Unified Map Controls & Filter Toolbar */}
          <div
            className="absolute bottom-4 left-4 z-20 flex items-center gap-1.5 bg-[#171719]/95 border border-[#26262A] rounded-lg p-1 shadow-2xl"
            ref={filterDropdownRef}
          >
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.4, z * 1.2))}
              title="Zoom In"
              className="p-2 rounded-md text-zinc-300 hover:bg-[#111113] transition-colors"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.55, z / 1.2))}
              title="Zoom Out"
              className="p-2 rounded-md text-zinc-300 hover:bg-[#111113] transition-colors"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={centerOnShip}
              title="Center on Ship"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-zinc-200 hover:bg-[#111113] transition-colors"
            >
              <Crosshair className="w-3.5 h-3.5 text-amber-400" />
              <span>Center</span>
            </button>

            <div className="h-4 w-px bg-[#26262A] mx-0.5" />

            <button
              type="button"
              onClick={() => {
                soundFX.playClick();
                setShowTerritories((v) => !v);
              }}
              title="Toggle Faction Territory Influence Overlay"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                showTerritories
                  ? 'bg-[#111113] text-amber-400 font-semibold'
                  : 'text-zinc-300 hover:bg-[#111113]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Territories</span>
            </button>

            <div className="h-4 w-px bg-[#26262A] mx-0.5" />

            {/* Filter Dropdown Toggle */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  soundFX.playClick();
                  setFilterOpen(!filterOpen);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  economyFilter !== 'All' || searchQuery.trim()
                    ? 'bg-amber-400 text-zinc-950 font-semibold'
                    : 'text-zinc-200 hover:bg-[#111113]'
                }`}
                title="Sector Filter Options"
              >
                <Filter className="w-3.5 h-3.5 text-amber-400" />
                <span>{economyFilter === 'All' ? 'Filter' : economyFilter}</span>
                {(economyFilter !== 'All' || searchQuery.trim()) && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                )}
              </button>

              {filterOpen && (
                <div className="absolute bottom-full left-0 mb-2 w-60 bg-[#171719] border border-[#26262A] rounded-xl p-3 shadow-2xl z-30 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between border-b border-[#26262A] pb-2">
                    <span className="font-bold text-zinc-100">Sector Filters</span>
                    <span className="font-mono text-zinc-400">
                      {filteredIds.size} / {galaxy.systemOrder.length}
                    </span>
                  </div>

                  <div className="relative w-full">
                    <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search system name..."
                      className="w-full pl-7 pr-2.5 py-1.5 text-xs bg-[#111113] border border-[#26262A] rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                    {ECONOMY_FILTERS.map((econ) => {
                      const active = economyFilter === econ;
                      const count =
                        econ === 'All'
                          ? galaxy.systemOrder.length
                          : galaxy.systemOrder.filter(
                              (id) => galaxy.systems[id].economy === econ
                            ).length;
                      return (
                        <button
                          key={econ}
                          type="button"
                          onClick={() => {
                            soundFX.playClick();
                            setEconomyFilter(econ);
                          }}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded-lg transition-colors ${
                            active
                              ? 'bg-[#111113] text-amber-400 font-semibold'
                              : 'text-zinc-300 hover:bg-[#111113] hover:text-zinc-100'
                          }`}
                        >
                          <span>{econ}</span>
                          <span className="font-mono tabular-nums text-zinc-500 text-[11px]">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Faction Legend */}
          <div className="hidden sm:flex absolute bottom-4 right-4 items-center gap-3 bg-[#171719]/90 border border-[#26262A] rounded-lg px-3 py-2 text-[11px] text-zinc-400">
            {Object.values(FACTIONS).map((fac) => (
              <div key={fac.id} className="flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className="w-2 h-2 rounded-full inline-block"
                  style={{ backgroundColor: fac.color }}
                />
                <span>{fac.name.split(' ')[0]}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right-Hand Fixed Sidebar (No panel-level scroll on desktop; inner boxes scroll only when needed) */}
      <aside className="w-full lg:w-[380px] bg-[#171719]/82 backdrop-blur-md border-t lg:border-t-0 lg:border-l border-[#26262A] flex flex-col min-h-0 overflow-y-auto lg:overflow-hidden shrink-0">
        <div className="p-4 flex flex-col gap-3 lg:flex-1 lg:min-h-0 lg:overflow-hidden">
          {/* Top System Inspector & Dock/Jump Controls (Fixed) */}
          <div className="shrink-0 space-y-2.5">
            {/* System Title Header */}
            <div className="border-b border-[#26262A] pb-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] text-zinc-400 flex flex-wrap items-center gap-1.5">
                    <span style={{ color: selectedPerks.factionColor }} className="font-medium">
                      {selectedPerks.factionName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Class {selectedSys.spectralClass}</span>
                    {isSelectedBorderNode && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-400 font-medium">Border Node</span>
                      </>
                    )}
                  </div>
                  <h2
                    className="text-lg font-bold text-zinc-50 leading-tight mt-0.5"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {selectedSys.name}
                  </h2>
                </div>
                {isDockedHere && (
                  <span className="text-[11px] font-mono font-medium text-amber-400 shrink-0">
                    Docked Here
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-300 mt-1.5">
                <span className="font-medium text-zinc-100">{selectedSys.economy}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Tech {selectedSys.techLevel}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Pop {selectedSys.population}M
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    selectedSys.security === 'Lawless'
                      ? 'text-rose-400'
                      : selectedSys.security === 'Contested'
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }
                >
                  {selectedSys.security}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums mt-1 text-zinc-400">
                <span className={selectedPerks.toneClass}>
                  {selectedPerks.tier} ({selectedPerks.rep > 0 ? `+${selectedPerks.rep}` : selectedPerks.rep})
                </span>
                <span aria-hidden="true">·</span>
                <span>{selectedPerks.tariffLabel}</span>
                {selectedSys.factionChangedDay && galaxy.day - selectedSys.factionChangedDay <= 14 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-300">Sovereignty Day {selectedSys.factionChangedDay}</span>
                  </>
                )}
              </div>
            </div>

            {/* Active System Event */}
            {selectedSys.activeEvent && (
              <div
                className={`p-2.5 rounded-lg bg-[#111113] border space-y-0.5 ${
                  selectedSys.activeEvent.type === 'Pirate Blockade'
                    ? 'border-rose-500/50'
                    : 'border-amber-500/40'
                }`}
              >
                <div
                  className={`flex items-center justify-between gap-2 text-xs font-semibold ${
                    selectedSys.activeEvent.type === 'Pirate Blockade'
                      ? 'text-rose-400'
                      : 'text-amber-400'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {selectedSys.activeEvent.type}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-zinc-400">
                    {selectedSys.activeEvent.daysRemaining}d left
                  </span>
                </div>
                <p className="text-[11px] text-zinc-300 leading-snug">
                  {selectedSys.activeEvent.description}
                </p>
              </div>
            )}

            {/* Navigation / Dock Actions */}
            {isDockedHere ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundFX.playClick();
                    onOpenSpaceport();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-zinc-950 bg-amber-400 rounded-lg hover:bg-amber-300 transition-colors"
                >
                  <Anchor className="w-3.5 h-3.5" />
                  <span>Spaceport</span>
                </button>
                <button
                  type="button"
                  disabled={selectedSys.activeEvent?.type === 'Pirate Blockade'}
                  onClick={() => {
                    soundFX.playClick();
                    onOpenMarket();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-100 bg-[#111113] border border-[#26262A] hover:border-[#34343A] rounded-lg hover:bg-[#171719] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                >
                  <Store className="w-3.5 h-3.5" />
                  <span>
                    {selectedSys.activeEvent?.type === 'Pirate Blockade'
                      ? 'Market Closed'
                      : 'Open Market'}
                  </span>
                </button>
              </div>
            ) : (
              <div className="p-2.5 rounded-lg bg-[#111113] border border-[#26262A] space-y-2">
                <div className="grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums">
                  <div>
                    <div className="text-zinc-500 font-sans">Hops</div>
                    <div className="text-zinc-100 font-semibold">
                      {Math.max(0, plannedRoute.path.length - 1)}
                    </div>
                  </div>
                  <div>
                    <div className="text-zinc-500 font-sans">Fuel Cost</div>
                    <div
                      className={`font-semibold ${
                        canAffordFuel ? 'text-zinc-100' : 'text-rose-400'
                      }`}
                    >
                      {plannedRoute.totalFuel} u
                    </div>
                  </div>
                  <div>
                    <div className="text-zinc-500 font-sans">Transit</div>
                    <div className="text-zinc-100 font-semibold">
                      {plannedRoute.totalDays} days
                    </div>
                  </div>
                </div>

                {routeCrossesBorder && (
                  <div className="text-[11px] text-amber-300/90 leading-snug">
                    Cross-border transit — expect frontier patrols &amp; customs checks.
                  </div>
                )}

                <button
                  type="button"
                  disabled={!plannedRoute.reachable || !canAffordFuel || Boolean(travelAnim)}
                  onClick={() => onJumpToSystem(plannedRoute)}
                  className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                    plannedRoute.reachable && canAffordFuel && !travelAnim
                      ? 'bg-amber-400 text-zinc-950 hover:bg-amber-300'
                      : 'bg-[#111113] text-zinc-500 cursor-not-allowed'
                  }`}
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>
                    {travelAnim
                      ? 'In Transit...'
                      : !canAffordFuel
                      ? 'Insufficient Fuel'
                      : `Jump to ${selectedSys.name}`}
                  </span>
                </button>
              </div>
            )}

            {/* Compact Station Facilities */}
            <div className="flex items-center justify-between gap-2 text-[11px] pt-0.5">
              <span className="font-medium text-zinc-300 inline-flex items-center gap-1.5 shrink-0">
                <Factory className="w-3.5 h-3.5 text-zinc-400" />
                {selectedSys.hasShipyard ? 'Drydock Available' : 'No Shipyard'}
              </span>
              <span
                className="text-zinc-400 truncate text-right"
                title={
                  selectedIntel
                    ? localMfgNames.length > 0
                      ? `Manufactures: ${localMfgNames.join(', ')}`
                      : 'No fabrication bays'
                    : 'Unmapped station'
                }
              >
                {selectedIntel
                  ? localMfgNames.length > 0
                    ? localMfgNames.join(' · ')
                    : 'No fabrication bays'
                  : 'Scan for manifests'}
              </span>
            </div>
          </div>

          {/* Box 1: Market Telemetry (Compact, scrolls internally only if needed) */}
          <section className="shrink-0 space-y-1.5 pt-2 border-t border-[#26262A]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-200">Market Telemetry</span>
              <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                {intelDeals
                  ? intelDeals.day === galaxy.day
                    ? 'Live Data'
                    : `Recorded ${formatGameDateWithDay(intelDeals.day)}`
                  : 'Unmapped'}
              </span>
            </div>

            <div className="max-h-[118px] overflow-y-auto bg-[#0B0B0C] border border-[#26262A]/90 rounded-xl p-2.5">
              {intelDeals ? (
                <div className="space-y-2">
                  <div>
                    <div className="text-[10px] text-zinc-500 mb-1">
                      Surplus Exports (Low Price)
                    </div>
                    <div className="space-y-1">
                      {intelDeals.bargains.map((item) => (
                        <div
                          key={item.cid}
                          className="flex items-center justify-between text-[11px] font-mono tabular-nums"
                        >
                          <span className="font-sans text-zinc-200 truncate pr-2">
                            {item.name}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-zinc-500">{item.stock}t</span>
                            <span className="text-emerald-400">
                              {item.price} cr ({item.deltaPct > 0 ? `+${item.deltaPct}` : item.deltaPct}%)
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-1.5 border-t border-[#26262A]/70">
                    <div className="text-[10px] text-zinc-500 mb-1">
                      Local Shortages (High Price)
                    </div>
                    <div className="space-y-1">
                      {intelDeals.shortages.map((item) => (
                        <div
                          key={item.cid}
                          className="flex items-center justify-between text-[11px] font-mono tabular-nums"
                        >
                          <span className="font-sans text-zinc-200 truncate pr-2">
                            {item.name}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-zinc-500">{item.stock}t</span>
                            <span className="text-amber-400">
                              {item.price} cr ({item.deltaPct > 0 ? `+${item.deltaPct}` : item.deltaPct}%)
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  Unmapped system. Visit this starport or install a Trade Relay to
                  scan market prices.
                </p>
              )}
            </div>
          </section>

          {/* Box 2: Active Charters (Scrolls internally only if needed) */}
          <section className="shrink-0 flex flex-col gap-1.5 pt-2 border-t border-[#26262A] min-h-0">
            <div className="flex items-center justify-between text-xs">
              <span
                className="font-semibold text-zinc-100 inline-flex items-center gap-1.5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                <ClipboardList className="w-3.5 h-3.5 text-amber-400" />
                <span>Active Charters</span>
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                  {activeContracts.length}/4
                </span>
                {onOpenContracts && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFX.playClick();
                      onOpenContracts();
                    }}
                    className="text-[11px] text-amber-400 hover:text-amber-300 transition-colors"
                  >
                    Board
                  </button>
                )}
              </div>
            </div>

            <div className="max-h-[132px] overflow-y-auto bg-[#0B0B0C] border border-[#26262A]/90 rounded-xl p-3">
              {activeContracts.length === 0 ? (
                <div className="flex items-start gap-2.5 text-xs text-zinc-400 leading-relaxed">
                  <BookOpen className="w-4 h-4 text-amber-400/80 shrink-0 mt-0.5" />
                  <span>
                    No active contracts. Accept charters matching your licenses from
                    the station board.
                  </span>
                </div>
              ) : (
                <div className="divide-y divide-[#26262A]/80">
                  {activeContracts.map((ctr) => {
                    const destSys = galaxy.systems[ctr.destinationSystemId];
                    const isAtDest = player.currentSystemId === ctr.destinationSystemId;
                    const daysLeft = ctr.deadlineDay - galaxy.day;

                    return (
                      <div
                        key={ctr.id}
                        className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-zinc-100 truncate">
                            {ctr.title}
                          </div>
                          <div className="text-[11px] text-zinc-400 font-mono tabular-nums flex items-center gap-1.5 mt-0.5">
                            <span>To {destSys?.name ?? 'Unknown'}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`inline-flex items-center gap-0.5 ${
                                daysLeft <= 2 ? 'text-rose-400' : 'text-zinc-400'
                              }`}
                            >
                              <Clock className="w-3 h-3" />
                              {daysLeft}d
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-400">
                              +{ctr.rewardCredits.toLocaleString()} cr
                            </span>
                          </div>
                        </div>

                        {isAtDest && onOpenContracts ? (
                          <button
                            type="button"
                            onClick={() => {
                              soundFX.playClick();
                              onOpenContracts();
                            }}
                            className="px-2 py-1 text-[11px] font-semibold rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30 transition-colors whitespace-nowrap shrink-0"
                          >
                            Turn In
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              soundFX.playClick();
                              onSelectSystem(ctr.destinationSystemId);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded bg-[#111113] border border-[#26262A] hover:border-[#34343A] text-zinc-200 hover:bg-[#171719] transition-colors whitespace-nowrap shrink-0"
                            title={`Plot course to ${destSys?.name ?? 'destination'}`}
                          >
                            <MapPin className="w-3 h-3 text-amber-400" />
                            <span>Plot</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Box 3: Galactic Wire & Captain's Log with Horizontal News Ticker */}
          <section className="lg:flex-1 lg:min-h-[136px] flex flex-col gap-1.5 pt-2 border-t border-[#26262A]">
            <div className="shrink-0 flex items-center justify-between text-xs">
              <span
                className="font-semibold text-zinc-100"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Galactic Wire &amp; Captain&apos;s Log
              </span>
              <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                {galaxy.logs.length} logs
              </span>
            </div>

            <div className="flex-1 min-h-0 bg-[#0B0B0C] border border-[#26262A]/90 rounded-xl flex flex-col overflow-hidden">
              {/* Live Horizontal News Ticker */}
              <div className="shrink-0 h-8 border-b border-[#26262A]/80 bg-[#171719]/90 flex items-center overflow-hidden">
                <div className="px-2.5 h-full flex items-center gap-1 border-r border-[#26262A]/80 bg-[#111113] text-[10px] font-mono font-semibold text-amber-400 shrink-0">
                  <Radio className="w-3 h-3" />
                  <span>WIRE</span>
                </div>

                <div
                  className="galactic-ticker-wrap flex-1 min-w-0 overflow-hidden"
                  title="Hover to pause Galactic Wire ticker"
                >
                  <div
                    className="galactic-ticker-track"
                    style={
                      {
                        '--ticker-duration': `${tickerDurationSec}s`,
                      } as React.CSSProperties
                    }
                  >
                    {[0, 1].map((dupIndex) => (
                      <div
                        key={dupIndex}
                        aria-hidden={dupIndex === 1}
                        className="flex items-center gap-5 pr-5 whitespace-nowrap"
                      >
                        {tickerItems.map((item) => (
                          <span
                            key={`${dupIndex}-${item.id}`}
                            className="inline-flex items-center gap-1.5 text-[11px]"
                          >
                            <span
                              className={`font-mono font-medium tabular-nums ${
                                item.tone === 'alert'
                                  ? 'text-rose-400'
                                  : item.tone === 'boom'
                                  ? 'text-emerald-400'
                                  : 'text-amber-400'
                              }`}
                            >
                              {item.tag}
                            </span>
                            <span className="text-zinc-300">{item.text}</span>
                            <span className="text-zinc-600 pl-1" aria-hidden="true">
                              ·
                            </span>
                          </span>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Self-Contained Scrollable Log Box */}
              <div className="flex-1 min-h-[84px] max-h-44 lg:max-h-none overflow-y-auto p-3 space-y-2">
                {galaxy.logs.length === 0 ? (
                  <div className="text-xs text-zinc-500">
                    No dispatches recorded yet.
                  </div>
                ) : (
                  galaxy.logs.slice(0, 24).map((log) => (
                    <div
                      key={log.id}
                      className="text-xs text-zinc-400 flex items-baseline gap-2.5 border-b border-[#26262A]/50 pb-1.5 last:border-b-0 last:pb-0"
                    >
                      <span className="font-mono text-[11px] text-zinc-500 tabular-nums shrink-0">
                        {formatGameDate(log.day)}
                      </span>
                      <span className="text-zinc-300 leading-relaxed">
                        {log.message}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
};
