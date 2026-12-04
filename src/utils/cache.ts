export interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

export class MemoryTtlCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly maxEntries: number;

  constructor(maxEntries = 100) {
    this.maxEntries = maxEntries;
  }

  getFresh(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() >= entry.expiresAt) return null;
    return entry.data;
  }

  getStale(key: string): T | null {
    return this.store.get(key)?.data ?? null;
  }

  set(key: string, data: T, ttlMs: number): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }

    this.store.set(key, {
      data,
      expiresAt: Date.now() + ttlMs,
    });
  }

  clear(): void {
    this.store.clear();
  }
}

function getSessionStorage(): Storage | undefined {
  return typeof sessionStorage !== "undefined" ? sessionStorage : undefined;
}

function getLocalStorage(): Storage | undefined {
  return typeof localStorage !== "undefined" ? localStorage : undefined;
}

function readStorageCache<T>(
  storage: Storage | undefined,
  key: string
): CacheEntry<T> | null {
  try {
    if (!storage) return null;
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (!parsed || typeof parsed.expiresAt !== "number" || !("data" in parsed)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeStorageCache<T>(
  storage: Storage | undefined,
  key: string,
  data: T,
  expiresAt: number
): void {
  try {
    if (!storage) return;
    storage.setItem(key, JSON.stringify({ data, expiresAt }));
  } catch {
    // Ignore storage quota or private-mode access errors
  }
}

function removeStorageCache(storage: Storage | undefined, key: string): void {
  try {
    storage?.removeItem(key);
  } catch {
    // Ignore storage access errors
  }
}

export function readSessionCache<T>(key: string): CacheEntry<T> | null {
  return readStorageCache<T>(getSessionStorage(), key);
}

export function writeSessionCache<T>(
  key: string,
  data: T,
  expiresAt: number
): void {
  writeStorageCache(getSessionStorage(), key, data, expiresAt);
}

export function removeSessionCache(key: string): void {
  removeStorageCache(getSessionStorage(), key);
}

export function readLocalCache<T>(key: string): CacheEntry<T> | null {
  return readStorageCache<T>(getLocalStorage(), key);
}

export function writeLocalCache<T>(
  key: string,
  data: T,
  expiresAt: number
): void {
  writeStorageCache(getLocalStorage(), key, data, expiresAt);
}

export function removeLocalCache(key: string): void {
  removeStorageCache(getLocalStorage(), key);
}
