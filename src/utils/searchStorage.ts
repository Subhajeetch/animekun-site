import type { HomepageAnime } from "@/types/homepage";

export const RECENT_SEARCHES_KEY = "animekun_recent_searches";
export const TRENDING_SEARCHES_KEY = "animekun_trending_searches";
const SEARCH_STORAGE_EVENT = "animekun:search-storage-change";

export const MAX_RECENT_SEARCHES = 8;
export const MAX_TRENDING_SEARCHES = 3;

function notifySearchStorageChange(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(SEARCH_STORAGE_EVENT));
}

function readJsonArray(key: string): unknown[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJsonArray(key: string, value: string[]): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(key, JSON.stringify(value));
    notifySearchStorageChange();
  } catch {
    // Ignore private-mode or storage quota errors
  }
}

function sanitizeTermList(raw: unknown[], max: number): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed) continue;

    const normalized = trimmed.toLowerCase();
    if (seen.has(normalized)) continue;

    seen.add(normalized);
    cleaned.push(trimmed);
    if (cleaned.length >= max) break;
  }

  return cleaned;
}

function areArraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((value, index) => value === b[index]);
}

export function subscribeSearchStorage(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (
      !event.key ||
      event.key === RECENT_SEARCHES_KEY ||
      event.key === TRENDING_SEARCHES_KEY
    ) {
      listener();
    }
  };

  window.addEventListener(SEARCH_STORAGE_EVENT, listener);
  window.addEventListener("storage", onStorage);

  return () => {
    window.removeEventListener(SEARCH_STORAGE_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function getRecentSearches(): string[] {
  return sanitizeTermList(readJsonArray(RECENT_SEARCHES_KEY), MAX_RECENT_SEARCHES);
}

export function addRecentSearch(term: string): string[] {
  const clean = term.trim();
  const current = getRecentSearches();
  if (!clean) return current;

  const normalized = clean.toLowerCase();
  const next = [
    clean,
    ...current.filter((item) => item.toLowerCase() !== normalized),
  ].slice(0, MAX_RECENT_SEARCHES);

  if (areArraysEqual(current, next)) {
    return current;
  }

  writeJsonArray(RECENT_SEARCHES_KEY, next);
  return next;
}

export function clearRecentSearches(): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.removeItem(RECENT_SEARCHES_KEY);
    notifySearchStorageChange();
  } catch {
    // Ignore storage access errors
  }
}

export function resolveHomepageAnimeTitle(anime: HomepageAnime): string {
  const candidates = [
    anime.title.english,
    anime.title.romaji,
    anime.title.native,
    anime.title.userPreferred,
  ];
  for (const candidate of candidates) {
    const trimmed = candidate?.trim() ?? "";
    if (trimmed.length > 0) return trimmed;
  }
  return "";
}

export function extractTrendingTitles(
  trending: HomepageAnime[],
  limit = MAX_TRENDING_SEARCHES
): string[] {
  const rawTitles = trending.map(resolveHomepageAnimeTitle);
  return sanitizeTermList(rawTitles, limit);
}

export function getTrendingSearches(): string[] {
  return sanitizeTermList(
    readJsonArray(TRENDING_SEARCHES_KEY),
    MAX_TRENDING_SEARCHES
  );
}

export function saveTrendingSearchesFromHomepage(
  trending: HomepageAnime[]
): string[] {
  const next = extractTrendingTitles(trending, MAX_TRENDING_SEARCHES);
  if (next.length === 0) {
    return getTrendingSearches();
  }

  const current = getTrendingSearches();
  if (areArraysEqual(current, next)) {
    return current;
  }

  writeJsonArray(TRENDING_SEARCHES_KEY, next);
  return next;
}
