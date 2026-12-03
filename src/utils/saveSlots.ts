import { SHIP_CLASSES } from '../data/commodities';
import {
  applyMilestoneEvaluation,
  getEquippedTitleInfo,
  TOTAL_MILESTONES,
} from '../data/milestones';
import {
  GalaxyState,
  PlayerState,
  SaveGamePayload,
  SaveSlotId,
  SaveSlotSummary,
} from '../types/game';

export const SAVE_SLOT_IDS: SaveSlotId[] = [
  'slot_1',
  'slot_2',
  'slot_3',
  'slot_4',
];

const LEGACY_SAVE_KEY = 'meridian_star_traders_save_v1';
const SLOT_PAYLOAD_PREFIX = 'starbound_merchant_slot_v2_';
const SLOT_INDEX_KEY = 'starbound_merchant_slots_index_v2';
const ACTIVE_SLOT_KEY = 'starbound_merchant_active_slot_v2';

export function formatSlotLabel(slotId: SaveSlotId): string {
  const num = slotId.split('_')[1] ?? '1';
  return `Slot ${num}`;
}

function normalizePayload(raw: SaveGamePayload): SaveGamePayload {
  const normalizedClassId =
    raw.player.ship.classId === 'mule_cargo' ? 'mule' : raw.player.ship.classId;
  const player: PlayerState = {
    ...raw.player,
    ship: {
      ...raw.player.ship,
      classId: normalizedClassId,
    },
    licenses:
      Array.isArray(raw.player.licenses) && raw.player.licenses.length > 0
        ? raw.player.licenses
        : ['Cargo'],
    visitedSystemIds: Array.isArray(raw.player.visitedSystemIds)
      ? raw.player.visitedSystemIds
      : Object.keys(
          raw.player.intelCache ?? {
            [raw.player.currentSystemId]: true,
          }
        ),
  };

  const evaluated = applyMilestoneEvaluation(player, raw.galaxy);
  return {
    version: 2,
    savedAt: raw.savedAt || new Date().toISOString(),
    player: evaluated.player,
    galaxy: evaluated.galaxy,
  };
}

export function buildSlotSummary(
  slotId: SaveSlotId,
  savedAt: string,
  player: PlayerState,
  galaxy: GalaxyState
): SaveSlotSummary {
  const shipDef =
    SHIP_CLASSES.find((s) => s.id === player.ship.classId) ?? SHIP_CLASSES[0];
  const currentSys = galaxy.systems[player.currentSystemId];
  const milestoneCount = Object.keys(player.unlockedMilestones ?? {}).length;

  return {
    slotId,
    savedAt,
    captainName: player.captainName,
    shipName: player.ship.customName,
    shipClassId: player.ship.classId,
    shipClassName: shipDef.name,
    credits: player.credits,
    day: galaxy.day,
    difficulty: galaxy.difficulty,
    seed: galaxy.seed,
    currentSystemName: currentSys?.name ?? 'Unknown Sector',
    milestoneCount,
    totalMilestones: TOTAL_MILESTONES,
    activeTitle: getEquippedTitleInfo(player).label,
  };
}

function readRawSlotPayload(slotId: SaveSlotId): SaveGamePayload | null {
  try {
    const raw = localStorage.getItem(`${SLOT_PAYLOAD_PREFIX}${slotId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SaveGamePayload;
    if (!parsed || !parsed.player || !parsed.galaxy) return null;
    return normalizePayload(parsed);
  } catch {
    return null;
  }
}

function readIndexMap(): Partial<Record<SaveSlotId, SaveSlotSummary>> {
  try {
    const raw = localStorage.getItem(SLOT_INDEX_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<Record<SaveSlotId, SaveSlotSummary>>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeIndexMap(index: Partial<Record<SaveSlotId, SaveSlotSummary>>) {
  try {
    localStorage.setItem(SLOT_INDEX_KEY, JSON.stringify(index));
  } catch {
    // Ignore storage quota errors
  }
}

export function getLastActiveSlotId(): SaveSlotId | null {
  try {
    const val = localStorage.getItem(ACTIVE_SLOT_KEY);
    if (val && SAVE_SLOT_IDS.includes(val as SaveSlotId)) {
      return val as SaveSlotId;
    }
    return null;
  } catch {
    return null;
  }
}

export function setLastActiveSlotId(slotId: SaveSlotId | null) {
  try {
    if (!slotId) {
      localStorage.removeItem(ACTIVE_SLOT_KEY);
    } else {
      localStorage.setItem(ACTIVE_SLOT_KEY, slotId);
    }
  } catch {
    // Ignore
  }
}

export function migrateLegacySaveIfNeeded(): void {
  try {
    const legacyRaw = localStorage.getItem(LEGACY_SAVE_KEY);
    if (!legacyRaw) return;
    const slot1Existing = localStorage.getItem(`${SLOT_PAYLOAD_PREFIX}slot_1`);
    if (!slot1Existing) {
      const parsed = JSON.parse(legacyRaw) as SaveGamePayload;
      if (parsed && parsed.player && parsed.galaxy) {
        const normalized = normalizePayload(parsed);
        saveGameToSlot('slot_1', normalized.player, normalized.galaxy, normalized.savedAt);
      }
    }
    localStorage.removeItem(LEGACY_SAVE_KEY);
  } catch {
    // Ignore malformed legacy save
  }
}

export function listSlotSummaries(): Record<SaveSlotId, SaveSlotSummary | null> {
  const index = readIndexMap();
  const result: Record<SaveSlotId, SaveSlotSummary | null> = {
    slot_1: null,
    slot_2: null,
    slot_3: null,
    slot_4: null,
  };
  let indexDirty = false;

  for (const slotId of SAVE_SLOT_IDS) {
    const payloadExists = localStorage.getItem(`${SLOT_PAYLOAD_PREFIX}${slotId}`) !== null;
    if (!payloadExists) {
      if (index[slotId]) {
        delete index[slotId];
        indexDirty = true;
      }
      result[slotId] = null;
      continue;
    }

    const indexed = index[slotId];
    if (
      indexed &&
      indexed.slotId === slotId &&
      typeof indexed.totalMilestones === 'number' &&
      typeof indexed.activeTitle === 'string'
    ) {
      result[slotId] = indexed;
    } else {
      const payload = readRawSlotPayload(slotId);
      if (payload) {
        const summary = buildSlotSummary(
          slotId,
          payload.savedAt,
          payload.player,
          payload.galaxy
        );
        index[slotId] = summary;
        result[slotId] = summary;
        indexDirty = true;
      } else {
        result[slotId] = null;
      }
    }
  }

  if (indexDirty) {
    writeIndexMap(index);
  }
  return result;
}

export function getMostRecentSlotId(
  summaries: Record<SaveSlotId, SaveSlotSummary | null>
): SaveSlotId | null {
  const lastActive = getLastActiveSlotId();
  let bestId: SaveSlotId | null = null;
  let bestTime = -1;

  for (const slotId of SAVE_SLOT_IDS) {
    const summary = summaries[slotId];
    if (!summary) continue;
    const ts = Date.parse(summary.savedAt) || 0;
    if (ts > bestTime) {
      bestTime = ts;
      bestId = slotId;
    }
  }

  if (lastActive && summaries[lastActive]) {
    // Prefer the most recently saved, or lastActive if timestamps tie
    if (!bestId) return lastActive;
  }
  return bestId;
}

export function loadSaveFromSlot(slotId: SaveSlotId): SaveGamePayload | null {
  const payload = readRawSlotPayload(slotId);
  if (!payload) return null;

  // Ensure index summary stays fresh (e.g. after milestone backfill)
  const index = readIndexMap();
  index[slotId] = buildSlotSummary(
    slotId,
    payload.savedAt,
    payload.player,
    payload.galaxy
  );
  writeIndexMap(index);
  setLastActiveSlotId(slotId);
  return payload;
}

export function saveGameToSlot(
  slotId: SaveSlotId,
  player: PlayerState,
  galaxy: GalaxyState,
  forcedSavedAt?: string
): { ok: boolean; summary?: SaveSlotSummary; error?: string } {
  try {
    const savedAt = forcedSavedAt ?? new Date().toISOString();
    const payload: SaveGamePayload = {
      version: 2,
      savedAt,
      player,
      galaxy,
    };
    localStorage.setItem(`${SLOT_PAYLOAD_PREFIX}${slotId}`, JSON.stringify(payload));
    const summary = buildSlotSummary(slotId, savedAt, player, galaxy);
    const index = readIndexMap();
    index[slotId] = summary;
    writeIndexMap(index);
    setLastActiveSlotId(slotId);
    return { ok: true, summary };
  } catch {
    return {
      ok: false,
      error: 'Browser storage quota reached. Free a save slot before saving.',
    };
  }
}

export function deleteSaveSlot(slotId: SaveSlotId): Record<SaveSlotId, SaveSlotSummary | null> {
  try {
    localStorage.removeItem(`${SLOT_PAYLOAD_PREFIX}${slotId}`);
    const index = readIndexMap();
    delete index[slotId];
    writeIndexMap(index);
    if (getLastActiveSlotId() === slotId) {
      setLastActiveSlotId(null);
    }
  } catch {
    // Ignore
  }
  return listSlotSummaries();
}
