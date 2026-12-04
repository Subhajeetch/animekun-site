import type { AnimeDetails } from "@/types/anilist";
import type {
  CustomWatchList,
  Language,
  StoredAnimeSnapshot,
  WatchHistoryEntry,
  WatchHistoryEpisode,
  WatchListEntry,
  WatchListStatus,
} from "@/types/watch";
import getAnimeId from "@/utils/getAnimeUrl";

const WATCHED_KEY = "animekun_watched";
const CURRENT_EP_KEY = "animekun_current_ep";
const LANGUAGE_KEY = "animekun_language";
const SERVER_HISTORY_KEY = "animekun_server_history";
const WATCH_LIST_KEY = "animekun_watch_list";
const CUSTOM_LISTS_KEY = "animekun_custom_lists";
const WATCH_HISTORY_KEY = "animekun_watch_history";
const AD_BLOCKER_NOTICE_KEY = "animekun_ad_blocker_notice";
const STORAGE_CHANGE_EVENT = "animekun:storage-change";

const SERVER_HISTORY_MAX = 10;
const WATCH_HISTORY_MAX_ANIMES = 100;
const CUSTOM_LIST_NAME_MAX_LEN = 36;
const CUSTOM_LIST_MAX_COUNT = 25;
export const AD_BLOCKER_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export interface DefaultListOption {
  id: WatchListStatus;
  label: string;
}

export const DEFAULT_WATCH_LISTS: DefaultListOption[] = [
  { id: "watching", label: "Watching" },
  { id: "plan_to_watch", label: "Want to Watch" },
  { id: "completed", label: "Watched" },
  { id: "on_hold", label: "On Hold" },
  { id: "dropped", label: "Dropped" },
];

const VALID_STATUS_SET = new Set<string>(
  DEFAULT_WATCH_LISTS.map((option) => option.id)
);

export function getStatusLabel(status: WatchListStatus): string {
  return (
    DEFAULT_WATCH_LISTS.find((item) => item.id === status)?.label ?? "Want to Watch"
  );
}

function notifyStorageChange(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(STORAGE_CHANGE_EVENT));
}

export function subscribeStorage(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (
      !e.key ||
      e.key === WATCH_LIST_KEY ||
      e.key === CUSTOM_LISTS_KEY ||
      e.key === WATCH_HISTORY_KEY ||
      e.key === WATCHED_KEY
    ) {
      listener();
    }
  };
  window.addEventListener(STORAGE_CHANGE_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(STORAGE_CHANGE_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown, broadcast = false): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    if (broadcast) notifyStorageChange();
  } catch {
    // ignore private-mode or quota errors
  }
}

export function toAnimeSnapshot(
  anime: AnimeDetails,
  slug?: string
): StoredAnimeSnapshot {
  const displayTitle =
    anime.title.english ??
    anime.title.userPreferred ??
    anime.title.romaji ??
    anime.title.native ??
    "Unknown Anime";

  return {
    id: anime.id,
    idMal: anime.idMal,
    slug: slug || getAnimeId(displayTitle, anime.id),
    title: {
      romaji: anime.title.romaji,
      english: anime.title.english,
      native: anime.title.native,
      userPreferred: anime.title.userPreferred,
    },
    coverImage: {
      extraLarge: anime.coverImage.extraLarge ?? null,
      large: anime.coverImage.large ?? null,
      medium: anime.coverImage.medium ?? null,
      color: anime.coverImage.color ?? null,
    },
    bannerImage: anime.bannerImage,
    format: anime.format,
    status: anime.status,
    season: anime.season,
    seasonYear: anime.seasonYear,
    episodes: anime.episodes,
    duration: anime.duration,
    genres: anime.genres ?? [],
    averageScore: anime.averageScore,
    popularity: anime.popularity,
    favourites: anime.favourites,
    isAdult: anime.isAdult,
    startDate: anime.startDate,
    endDate: anime.endDate,
    trailer: anime.trailer,
    studios: anime.studios ?? [],
    siteUrl: anime.siteUrl,
  };
}

// ── Watched Episodes ──────────────────────────────────────────────────────────

export function getWatchedEpisodes(animeId: string): number[] {
  const parsed = readJson<Record<string, number[]>>(WATCHED_KEY, {});
  return Array.isArray(parsed[animeId]) ? parsed[animeId] : [];
}

export function markEpisodeWatched(animeId: string, episodeNumber: number): void {
  const parsed = readJson<Record<string, number[]>>(WATCHED_KEY, {});
  const list = Array.isArray(parsed[animeId]) ? parsed[animeId] : [];
  if (!list.includes(episodeNumber)) {
    parsed[animeId] = [...list, episodeNumber];
    writeJson(WATCHED_KEY, parsed);
  }
}

// ── Current Episode ───────────────────────────────────────────────────────────

export function getCurrentEpisode(animeId: string): number | null {
  const parsed = readJson<Record<string, number>>(CURRENT_EP_KEY, {});
  const val = parsed[animeId];
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

export function setCurrentEpisode(animeId: string, episodeNumber: number): void {
  const parsed = readJson<Record<string, number>>(CURRENT_EP_KEY, {});
  parsed[animeId] = episodeNumber;
  writeJson(CURRENT_EP_KEY, parsed);
}

// ── Language ──────────────────────────────────────────────────────────────────

export function getLanguage(animeId: string): Language {
  const parsed = readJson<Record<string, Language>>(LANGUAGE_KEY, {});
  return parsed[animeId] === "dub" ? "dub" : "sub";
}

export function setLanguage(animeId: string, lang: Language): void {
  const parsed = readJson<Record<string, Language>>(LANGUAGE_KEY, {});
  parsed[animeId] = lang;
  writeJson(LANGUAGE_KEY, parsed);
}

// ── Server History ────────────────────────────────────────────────────────────

export function getServerHistory(): string[] {
  const list = readJson<unknown>(SERVER_HISTORY_KEY, []);
  return Array.isArray(list)
    ? list.filter((item): item is string => typeof item === "string")
    : [];
}

export function addServerToHistory(serverId: string): void {
  const history = getServerHistory().filter((s) => s !== serverId);
  const updated = [serverId, ...history].slice(0, SERVER_HISTORY_MAX);
  writeJson(SERVER_HISTORY_KEY, updated);
}

export function getPreferredServer(availableServerIds: string[]): string | null {
  const history = getServerHistory();
  for (const id of history) {
    if (availableServerIds.includes(id)) return id;
  }
  return null;
}

// ── Custom Watch Lists ────────────────────────────────────────────────────────

export function getCustomLists(): CustomWatchList[] {
  const raw = readJson<unknown>(CUSTOM_LISTS_KEY, []);
  if (!Array.isArray(raw)) return [];

  return raw
    .filter(
      (item): item is CustomWatchList =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as CustomWatchList).id === "string" &&
        typeof (item as CustomWatchList).name === "string" &&
        (item as CustomWatchList).name.trim().length > 0 &&
        typeof (item as CustomWatchList).createdAt === "number"
    )
    .sort((a, b) => a.createdAt - b.createdAt);
}

export type CreateCustomListResult =
  | { ok: true; list: CustomWatchList }
  | { ok: false; reason: "empty" | "duplicate" | "limit" };

export function createCustomList(rawName: string): CreateCustomListResult {
  const name = rawName.trim().slice(0, CUSTOM_LIST_NAME_MAX_LEN);
  if (!name) {
    return { ok: false, reason: "empty" };
  }

  const normalized = name.toLowerCase();
  const matchesDefault = DEFAULT_WATCH_LISTS.some(
    (def) => def.label.toLowerCase() === normalized
  );
  const existing = getCustomLists();
  const matchesCustom = existing.some(
    (item) => item.name.toLowerCase() === normalized
  );

  if (matchesDefault || matchesCustom) {
    return { ok: false, reason: "duplicate" };
  }

  if (existing.length >= CUSTOM_LIST_MAX_COUNT) {
    return { ok: false, reason: "limit" };
  }

  const slugPart = normalized
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  const id = `custom:${slugPart || "list"}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;

  const created: CustomWatchList = {
    id,
    name,
    createdAt: Date.now(),
  };

  writeJson(CUSTOM_LISTS_KEY, [...existing, created], true);
  return { ok: true, list: created };
}

export function deleteCustomList(listId: string): void {
  const existing = getCustomLists();
  const filtered = existing.filter((item) => item.id !== listId);
  if (filtered.length !== existing.length) {
    writeJson(CUSTOM_LISTS_KEY, filtered, false);
  }

  const map = readWatchListMap();
  let mapChanged = false;

  for (const [key, entry] of Object.entries(map)) {
    if (!entry.customListIds.includes(listId)) continue;
    mapChanged = true;
    const nextCustomIds = entry.customListIds.filter((id) => id !== listId);
    if (!entry.status && nextCustomIds.length === 0) {
      delete map[key];
    } else {
      map[key] = {
        ...entry,
        customListIds: nextCustomIds,
        updatedAt: Date.now(),
      };
    }
  }

  if (mapChanged) {
    writeJson(WATCH_LIST_KEY, map, true);
  } else {
    notifyStorageChange();
  }
}

// ── Watch List Entries ────────────────────────────────────────────────────────

function readWatchListMap(): Record<string, WatchListEntry> {
  const raw = readJson<unknown>(WATCH_LIST_KEY, {});
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};

  const validCustomIds = new Set(getCustomLists().map((l) => l.id));
  const map: Record<string, WatchListEntry> = {};

  for (const [key, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!entry || typeof entry !== "object") continue;
    const candidate = entry as Partial<WatchListEntry>;
    if (!candidate.anime || typeof candidate.anime.id !== "number") continue;

    const addedAt =
      typeof candidate.addedAt === "number" ? candidate.addedAt : Date.now();
    const updatedAt =
      typeof candidate.updatedAt === "number" ? candidate.updatedAt : addedAt;

    const hasModernShape =
      "status" in candidate || "customListIds" in candidate;

    const status: WatchListStatus | null = hasModernShape
      ? typeof candidate.status === "string" && VALID_STATUS_SET.has(candidate.status)
        ? (candidate.status as WatchListStatus)
        : null
      : "plan_to_watch";

    const customListIds = Array.isArray(candidate.customListIds)
      ? candidate.customListIds.filter(
          (id): id is string =>
            typeof id === "string" && validCustomIds.has(id)
        )
      : [];

    if (!status && customListIds.length === 0) continue;

    map[key] = {
      anime: candidate.anime,
      status,
      customListIds,
      addedAt,
      updatedAt,
    };
  }

  return map;
}

export function getWatchList(
  sortBy: "recent" | "title" = "recent",
  filterListId?: "all" | WatchListStatus | string
): WatchListEntry[] {
  let entries = Object.values(readWatchListMap());

  if (filterListId && filterListId !== "all") {
    if (VALID_STATUS_SET.has(filterListId)) {
      entries = entries.filter((entry) => entry.status === filterListId);
    } else {
      entries = entries.filter((entry) =>
        entry.customListIds.includes(filterListId)
      );
    }
  }

  if (sortBy === "title") {
    return entries.sort((a, b) => {
      const titleA =
        a.anime.title.english ?? a.anime.title.romaji ?? a.anime.title.native ?? "";
      const titleB =
        b.anime.title.english ?? b.anime.title.romaji ?? b.anime.title.native ?? "";
      return titleA.localeCompare(titleB);
    });
  }

  return entries.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getWatchListEntry(
  animeId: number | string
): WatchListEntry | null {
  const map = readWatchListMap();
  return map[String(animeId)] ?? null;
}

export function isInWatchList(animeId: number | string): boolean {
  return getWatchListEntry(animeId) !== null;
}

export function setAnimeWatchStatus(
  anime: StoredAnimeSnapshot,
  status: WatchListStatus | null
): WatchListEntry | null {
  const map = readWatchListMap();
  const key = String(anime.id);
  const existing = map[key];
  const customListIds = existing?.customListIds ?? [];
  const now = Date.now();

  if (status === null && customListIds.length === 0) {
    delete map[key];
    writeJson(WATCH_LIST_KEY, map, true);
    return null;
  }

  const nextEntry: WatchListEntry = {
    anime,
    status,
    customListIds,
    addedAt: existing?.addedAt ?? now,
    updatedAt: now,
  };
  map[key] = nextEntry;
  writeJson(WATCH_LIST_KEY, map, true);
  return nextEntry;
}

export function toggleAnimeInCustomList(
  anime: StoredAnimeSnapshot,
  customListId: string
): WatchListEntry | null {
  const validIds = new Set(getCustomLists().map((l) => l.id));
  if (!validIds.has(customListId)) {
    return getWatchListEntry(anime.id);
  }

  const map = readWatchListMap();
  const key = String(anime.id);
  const existing = map[key];
  const prevCustomIds = existing?.customListIds ?? [];
  const isMember = prevCustomIds.includes(customListId);

  const nextCustomIds = isMember
    ? prevCustomIds.filter((id) => id !== customListId)
    : [...prevCustomIds, customListId];

  const status = existing?.status ?? null;
  const now = Date.now();

  if (status === null && nextCustomIds.length === 0) {
    delete map[key];
    writeJson(WATCH_LIST_KEY, map, true);
    return null;
  }

  const nextEntry: WatchListEntry = {
    anime,
    status,
    customListIds: nextCustomIds,
    addedAt: existing?.addedAt ?? now,
    updatedAt: now,
  };
  map[key] = nextEntry;
  writeJson(WATCH_LIST_KEY, map, true);
  return nextEntry;
}

export function addToWatchList(
  anime: StoredAnimeSnapshot,
  status: WatchListStatus = "plan_to_watch"
): void {
  setAnimeWatchStatus(anime, status);
}

export function removeFromWatchList(animeId: number | string): void {
  const map = readWatchListMap();
  const key = String(animeId);
  if (!(key in map)) return;
  delete map[key];
  writeJson(WATCH_LIST_KEY, map, true);
}

export function toggleWatchList(anime: StoredAnimeSnapshot): boolean {
  if (isInWatchList(anime.id)) {
    removeFromWatchList(anime.id);
    return false;
  }
  addToWatchList(anime, "plan_to_watch");
  return true;
}

export function clearWatchList(
  filterListId?: "all" | WatchListStatus | string
): void {
  if (!filterListId || filterListId === "all") {
    writeJson(WATCH_LIST_KEY, {}, true);
    return;
  }

  const map = readWatchListMap();
  let changed = false;

  for (const [key, entry] of Object.entries(map)) {
    if (VALID_STATUS_SET.has(filterListId)) {
      if (entry.status !== filterListId) continue;
      changed = true;
      if (entry.customListIds.length === 0) {
        delete map[key];
      } else {
        map[key] = { ...entry, status: null, updatedAt: Date.now() };
      }
    } else if (entry.customListIds.includes(filterListId)) {
      changed = true;
      const nextCustomIds = entry.customListIds.filter((id) => id !== filterListId);
      if (!entry.status && nextCustomIds.length === 0) {
        delete map[key];
      } else {
        map[key] = { ...entry, customListIds: nextCustomIds, updatedAt: Date.now() };
      }
    }
  }

  if (changed) {
    writeJson(WATCH_LIST_KEY, map, true);
  }
}

// ── Watch History ─────────────────────────────────────────────────────────────

function readWatchHistoryMap(): Record<string, WatchHistoryEntry> {
  const raw = readJson<unknown>(WATCH_HISTORY_KEY, {});
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const map: Record<string, WatchHistoryEntry> = {};
  for (const [key, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!entry || typeof entry !== "object") continue;
    const candidate = entry as Partial<WatchHistoryEntry>;
    if (
      candidate.anime &&
      typeof candidate.anime.id === "number" &&
      typeof candidate.lastWatchedAt === "number" &&
      Array.isArray(candidate.episodes)
    ) {
      map[key] = {
        anime: candidate.anime,
        lastEpisode:
          typeof candidate.lastEpisode === "number" ? candidate.lastEpisode : 1,
        lastWatchedAt: candidate.lastWatchedAt,
        episodes: candidate.episodes.filter(
          (ep): ep is WatchHistoryEpisode =>
            Boolean(ep) &&
            typeof ep.episode === "number" &&
            typeof ep.watchedAt === "number"
        ),
      };
    }
  }
  return map;
}

export interface RecordWatchHistoryInput {
  anime: StoredAnimeSnapshot;
  episode: number;
  episodeTitle?: string | null;
  language: Language;
  serverId?: string | null;
  serverName?: string | null;
  watchedAt?: number;
}

export function recordWatchHistory(input: RecordWatchHistoryInput): void {
  const {
    anime,
    episode,
    episodeTitle = null,
    language,
    serverId = null,
    serverName = null,
    watchedAt = Date.now(),
  } = input;

  if (!Number.isFinite(episode) || episode <= 0) return;

  const map = readWatchHistoryMap();
  const key = String(anime.id);
  const existing = map[key];
  const prevEpisodes = existing?.episodes ?? [];
  const prevEp = prevEpisodes.find((ep) => ep.episode === episode);

  const nextEpisode: WatchHistoryEpisode = {
    episode,
    episodeTitle: episodeTitle ?? prevEp?.episodeTitle ?? null,
    language,
    serverId: serverId ?? prevEp?.serverId ?? null,
    serverName: serverName ?? prevEp?.serverName ?? null,
    watchedAt,
    progressSeconds: prevEp?.progressSeconds,
    durationSeconds: prevEp?.durationSeconds,
    percent: prevEp?.percent,
  };

  const mergedEpisodes = [
    nextEpisode,
    ...prevEpisodes.filter((ep) => ep.episode !== episode),
  ].sort((a, b) => b.watchedAt - a.watchedAt || b.episode - a.episode);

  const latestWatchedAt = Math.max(
    watchedAt,
    ...mergedEpisodes.map((ep) => ep.watchedAt)
  );

  map[key] = {
    anime,
    lastEpisode: episode,
    lastWatchedAt: latestWatchedAt,
    episodes: mergedEpisodes,
  };

  const keys = Object.keys(map);
  if (keys.length > WATCH_HISTORY_MAX_ANIMES) {
    const sortedOldest = Object.entries(map).sort(
      ([, a], [, b]) => a.lastWatchedAt - b.lastWatchedAt
    );
    const excess = sortedOldest.slice(0, keys.length - WATCH_HISTORY_MAX_ANIMES);
    for (const [oldKey] of excess) {
      delete map[oldKey];
    }
  }

  writeJson(WATCH_HISTORY_KEY, map, true);
}

export function updateWatchHistoryProgress(
  animeId: number | string,
  episode: number,
  progress: { currentTime: number; duration: number; percent: number }
): void {
  const map = readWatchHistoryMap();
  const key = String(animeId);
  const entry = map[key];
  if (!entry) return;

  const target = entry.episodes.find((ep) => ep.episode === episode);
  if (!target) return;

  const computedPercent =
    progress.percent > 0
      ? progress.percent
      : progress.duration > 0
      ? (progress.currentTime / progress.duration) * 100
      : 0;

  target.progressSeconds = progress.currentTime;
  target.durationSeconds = progress.duration;
  target.percent = Math.min(Math.max(computedPercent, 0), 100);

  writeJson(WATCH_HISTORY_KEY, map, true);
}

export function getWatchHistory(order: "desc" | "asc" = "desc"): WatchHistoryEntry[] {
  const entries = Object.values(readWatchHistoryMap()).map((entry) => ({
    ...entry,
    episodes: [...entry.episodes].sort(
      (a, b) => b.watchedAt - a.watchedAt || b.episode - a.episode
    ),
  }));

  return entries.sort((a, b) =>
    order === "asc"
      ? a.lastWatchedAt - b.lastWatchedAt
      : b.lastWatchedAt - a.lastWatchedAt
  );
}

export function removeHistoryEpisode(
  animeId: number | string,
  episode: number
): void {
  const map = readWatchHistoryMap();
  const key = String(animeId);
  const entry = map[key];
  if (!entry) return;

  const remaining = entry.episodes.filter((ep) => ep.episode !== episode);
  if (remaining.length === 0) {
    delete map[key];
  } else {
    remaining.sort((a, b) => b.watchedAt - a.watchedAt || b.episode - a.episode);
    map[key] = {
      ...entry,
      lastEpisode: remaining[0]!.episode,
      lastWatchedAt: remaining[0]!.watchedAt,
      episodes: remaining,
    };
  }
  writeJson(WATCH_HISTORY_KEY, map, true);
}

export function removeHistoryAnime(animeId: number | string): void {
  const map = readWatchHistoryMap();
  const key = String(animeId);
  if (!(key in map)) return;
  delete map[key];
  writeJson(WATCH_HISTORY_KEY, map, true);
}

export function clearWatchHistory(): void {
  writeJson(WATCH_HISTORY_KEY, {}, true);
}

// ── Ad Blocker Notice ─────────────────────────────────────────────────────────

interface AdBlockerNoticeState {
  permanent?: boolean;
  gotItAt?: number;
}

export function shouldShowAdBlockerNotice(now = Date.now()): boolean {
  const state = readJson<AdBlockerNoticeState | null>(AD_BLOCKER_NOTICE_KEY, null);
  if (!state || typeof state !== "object") return true;
  if (state.permanent === true) return false;

  if (
    typeof state.gotItAt === "number" &&
    Number.isFinite(state.gotItAt) &&
    now >= state.gotItAt &&
    now - state.gotItAt < AD_BLOCKER_COOLDOWN_MS
  ) {
    return false;
  }

  return true;
}

export function dismissAdBlockerGotIt(now = Date.now()): void {
  writeJson(AD_BLOCKER_NOTICE_KEY, {
    permanent: false,
    gotItAt: now,
  } satisfies AdBlockerNoticeState);
}

export function dismissAdBlockerPermanently(): void {
  writeJson(AD_BLOCKER_NOTICE_KEY, {
    permanent: true,
  } satisfies AdBlockerNoticeState);
}
