import config from "@/config/app.config";
import { MediaFormat, type AnimeResult } from "@/types/anilist";
import type { AnimeType } from "@/types/anime-card";
import { postToAniList } from "@/services/anilist/client";
import { MemoryTtlCache } from "@/utils/cache";
import { isAbortError } from "@/utils/errors";

export type CatalogKind = "most-popular" | "latest-updated" | "top-100";
export type CatalogFormatFilter = "all" | "TV" | "MOVIE" | "OVA" | "ONA";

export interface CatalogAnimeItem extends AnimeType {
  description: string | null;
  latestEpisode?: {
    episode: number | null;
    airingAt: number | null;
    airingAtDate: string | null;
  };
}

export interface CatalogResponse {
  results: CatalogAnimeItem[];
  currentPage: number;
  perPage: number;
  hasNextPage: boolean;
  totalPages: number;
  appliedFormat: CatalogFormatFilter;
}

const catalogCache = new MemoryTtlCache<CatalogResponse>(80);

const TOP_100_LIMIT = 100;

const CATALOG_MEDIA_FRAGMENT = `
fragment CatalogAnimeCard on Media {
  id
  idMal
  title {
    romaji
    english
    native
    userPreferred
  }
  description
  coverImage {
    extraLarge
    large
    medium
    color
  }
  bannerImage
  format
  status
  season
  seasonYear
  episodes
  duration
  genres
  averageScore
  popularity
  favourites
  isAdult
  startDate {
    year
    month
    day
  }
  endDate {
    year
    month
    day
  }
  trailer {
    id
    site
    thumbnail
  }
  studios(isMain: true) {
    nodes {
      id
      name
      isAnimationStudio
    }
  }
  siteUrl
}
`;

const MOST_POPULAR_QUERY = `
query MostPopularAnime($page: Int, $perPage: Int, $format: MediaFormat) {
  Page(page: $page, perPage: $perPage) {
    pageInfo {
      total
      currentPage
      perPage
      lastPage
      hasNextPage
    }
    media(type: ANIME, sort: [POPULARITY_DESC], format: $format, isAdult: false) {
      ...CatalogAnimeCard
    }
  }
}
${CATALOG_MEDIA_FRAGMENT}
`;

const TOP_100_QUERY = `
query TopRatedAnime($page: Int, $perPage: Int, $format: MediaFormat) {
  Page(page: $page, perPage: $perPage) {
    pageInfo {
      total
      currentPage
      perPage
      lastPage
      hasNextPage
    }
    media(
      type: ANIME
      sort: [SCORE_DESC, POPULARITY_DESC]
      format: $format
      isAdult: false
      averageScore_greater: 1
    ) {
      ...CatalogAnimeCard
    }
  }
}
${CATALOG_MEDIA_FRAGMENT}
`;

const LATEST_UPDATED_QUERY = `
query LatestUpdatedAnime($page: Int, $perPage: Int, $now: Int!) {
  Page(page: $page, perPage: $perPage) {
    pageInfo {
      total
      currentPage
      perPage
      lastPage
      hasNextPage
    }
    airingSchedules(notYetAired: false, airingAt_lesser: $now, sort: [TIME_DESC]) {
      episode
      airingAt
      media {
        ...CatalogAnimeCard
      }
    }
  }
}
${CATALOG_MEDIA_FRAGMENT}
`;

interface RawPageInfo {
  total: number;
  currentPage: number;
  perPage: number;
  lastPage: number;
  hasNextPage: boolean;
}

interface RawCatalogMedia {
  id: number;
  idMal?: number | null;
  title?: {
    romaji?: string | null;
    english?: string | null;
    native?: string | null;
    userPreferred?: string | null;
  } | null;
  description?: string | null;
  coverImage?: {
    extraLarge?: string | null;
    large?: string | null;
    medium?: string | null;
    color?: string | null;
  } | null;
  bannerImage?: string | null;
  format?: AnimeResult["format"];
  status?: AnimeResult["status"];
  season?: AnimeResult["season"];
  seasonYear?: number | null;
  episodes?: number | null;
  duration?: number | null;
  genres?: string[] | null;
  averageScore?: number | null;
  popularity?: number | null;
  favourites?: number | null;
  isAdult?: boolean | null;
  startDate?: AnimeResult["startDate"] | null;
  endDate?: AnimeResult["endDate"] | null;
  trailer?: AnimeResult["trailer"] | null;
  studios?: {
    nodes?: Array<{
      id: number;
      name: string;
      isAnimationStudio: boolean;
    }> | null;
  } | null;
  siteUrl?: string | null;
}

interface RawCatalogMediaPageData {
  Page?: {
    pageInfo?: RawPageInfo | null;
    media?: RawCatalogMedia[] | null;
  } | null;
}

interface RawLatestScheduleItem {
  episode?: number | null;
  airingAt?: number | null;
  media?: RawCatalogMedia | null;
}

interface RawLatestUpdatedPageData {
  Page?: {
    pageInfo?: RawPageInfo | null;
    airingSchedules?: RawLatestScheduleItem[] | null;
  } | null;
}

const ALLOWED_FORMATS = new Set<CatalogFormatFilter>([
  "all",
  "TV",
  "MOVIE",
  "OVA",
  "ONA",
]);

export function normalizeCatalogFormat(raw?: string | null): CatalogFormatFilter {
  if (!raw) return "all";
  const upper = raw.trim().toUpperCase();
  if (ALLOWED_FORMATS.has(upper as CatalogFormatFilter)) {
    return upper as CatalogFormatFilter;
  }
  return "all";
}

function toMediaFormatVar(format: CatalogFormatFilter): MediaFormat | undefined {
  switch (format) {
    case "TV":
      return MediaFormat.TV;
    case "MOVIE":
      return MediaFormat.MOVIE;
    case "OVA":
      return MediaFormat.OVA;
    case "ONA":
      return MediaFormat.ONA;
    default:
      return undefined;
  }
}

function clampPerPage(perPage: number, fallback = 32): number {
  if (!Number.isFinite(perPage)) return fallback;
  // AniList caps Page(perPage) at 50
  return Math.min(Math.max(Math.floor(perPage), 1), 50);
}

function clampPage(page: number): number {
  return Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
}

function toCatalogAnimeItem(
  media: RawCatalogMedia | null | undefined
): CatalogAnimeItem | null {
  if (!media || typeof media.id !== "number") return null;

  return {
    id: media.id,
    idMal: media.idMal ?? null,
    title: {
      romaji: media.title?.romaji ?? null,
      english: media.title?.english ?? null,
      native: media.title?.native ?? null,
      userPreferred: media.title?.userPreferred ?? null,
    },
    description: media.description ?? null,
    coverImage: {
      extraLarge: media.coverImage?.extraLarge ?? null,
      large: media.coverImage?.large ?? null,
      medium: media.coverImage?.medium ?? null,
      color: media.coverImage?.color ?? null,
    },
    bannerImage: media.bannerImage ?? null,
    format: media.format ?? null,
    status: media.status ?? null,
    season: media.season ?? null,
    seasonYear: media.seasonYear ?? null,
    episodes: media.episodes ?? null,
    duration: media.duration ?? null,
    genres: media.genres ?? [],
    averageScore: media.averageScore ?? null,
    popularity: media.popularity ?? null,
    favourites: media.favourites ?? null,
    isAdult: Boolean(media.isAdult),
    startDate: {
      year: media.startDate?.year ?? null,
      month: media.startDate?.month ?? null,
      day: media.startDate?.day ?? null,
    },
    endDate: {
      year: media.endDate?.year ?? null,
      month: media.endDate?.month ?? null,
      day: media.endDate?.day ?? null,
    },
    trailer: media.trailer ?? null,
    studios: (media.studios?.nodes ?? []).map((node) => ({
      id: node.id,
      name: node.name,
      isAnimationStudio: node.isAnimationStudio,
    })),
    siteUrl: media.siteUrl ?? null,
  };
}

export function clearCatalogCache(): void {
  catalogCache.clear();
}

async function fetchMediaCatalogPage(options: {
  cachePrefix: "most-popular" | "top-100";
  query: string;
  page: number;
  perPage: number;
  format?: string | null;
  maxTotalItems?: number;
  ttlMs: number;
  signal?: AbortSignal;
}): Promise<CatalogResponse> {
  const safePage = clampPage(options.page);
  const safePerPage = clampPerPage(options.perPage, 25);
  const appliedFormat = normalizeCatalogFormat(options.format);
  const maxPages = options.maxTotalItems
    ? Math.max(1, Math.ceil(options.maxTotalItems / safePerPage))
    : undefined;

  if (maxPages !== undefined && safePage > maxPages) {
    return {
      results: [],
      currentPage: safePage,
      perPage: safePerPage,
      hasNextPage: false,
      totalPages: maxPages,
      appliedFormat,
    };
  }

  const cacheKey = `${options.cachePrefix}:${safePage}:${safePerPage}:${appliedFormat}`;
  const fresh = catalogCache.getFresh(cacheKey);
  if (fresh) return fresh;

  try {
    const data = await postToAniList<RawCatalogMediaPageData>(
      options.query,
      {
        page: safePage,
        perPage: safePerPage,
        format: toMediaFormatVar(appliedFormat),
      },
      { signal: options.signal }
    );

    const pageData = data.Page;
    const rawMedia = pageData?.media ?? [];
    const pageInfo = pageData?.pageInfo;

    const mapped = rawMedia
      .map(toCatalogAnimeItem)
      .filter((item): item is CatalogAnimeItem => item !== null && !item.isAdult);

    const remainingCap = options.maxTotalItems
      ? Math.max(0, options.maxTotalItems - (safePage - 1) * safePerPage)
      : mapped.length;
    const results = mapped.slice(0, remainingCap);

    const rawLastPage = pageInfo?.lastPage ?? (results.length > 0 ? safePage : 0);
    const totalPages =
      maxPages !== undefined ? Math.min(rawLastPage, maxPages) : rawLastPage;
    const currentPage = pageInfo?.currentPage ?? safePage;
    const hasNextPage =
      maxPages !== undefined
        ? currentPage < totalPages && Boolean(pageInfo?.hasNextPage)
        : Boolean(pageInfo?.hasNextPage);

    const response: CatalogResponse = {
      results,
      currentPage,
      perPage: pageInfo?.perPage ?? safePerPage,
      hasNextPage,
      totalPages,
      appliedFormat,
    };

    catalogCache.set(cacheKey, response, options.ttlMs);
    return response;
  } catch (error) {
    if (isAbortError(error)) throw error;
    const stale = catalogCache.getStale(cacheKey);
    if (stale) return stale;
    throw error;
  }
}

export async function getMostPopularAnime(
  params?: { page?: number; perPage?: number; format?: string | null },
  signal?: AbortSignal
): Promise<CatalogResponse> {
  return fetchMediaCatalogPage({
    cachePrefix: "most-popular",
    query: MOST_POPULAR_QUERY,
    page: params?.page ?? 1,
    perPage: params?.perPage ?? 32,
    format: params?.format,
    ttlMs: config.CACHE_TTL.GENRE_MS,
    signal,
  });
}

export async function getTop100Anime(
  params?: { page?: number; perPage?: number; format?: string | null },
  signal?: AbortSignal
): Promise<CatalogResponse> {
  return fetchMediaCatalogPage({
    cachePrefix: "top-100",
    query: TOP_100_QUERY,
    page: params?.page ?? 1,
    perPage: params?.perPage ?? 25,
    format: params?.format,
    maxTotalItems: TOP_100_LIMIT,
    ttlMs: config.CACHE_TTL.GENRE_MS,
    signal,
  });
}

export async function getLatestUpdatedAnime(
  params?: { page?: number; perPage?: number },
  signal?: AbortSignal
): Promise<CatalogResponse> {
  const safePage = clampPage(params?.page ?? 1);
  const safePerPage = clampPerPage(params?.perPage ?? 50, 50);
  const cacheKey = `latest-updated:${safePage}:${safePerPage}`;

  const fresh = catalogCache.getFresh(cacheKey);
  if (fresh) return fresh;

  const nowSeconds = Math.floor(Date.now() / 1000);

  try {
    const data = await postToAniList<RawLatestUpdatedPageData>(
      LATEST_UPDATED_QUERY,
      {
        page: safePage,
        perPage: safePerPage,
        now: nowSeconds,
      },
      { signal }
    );

    const pageData = data.Page;
    const schedules = pageData?.airingSchedules ?? [];
    const pageInfo = pageData?.pageInfo;

    const deduped = new Map<number, CatalogAnimeItem>();
    for (const schedule of schedules) {
      const anime = toCatalogAnimeItem(schedule.media);
      if (!anime || anime.isAdult || deduped.has(anime.id)) continue;

      deduped.set(anime.id, {
        ...anime,
        latestEpisode: {
          episode: schedule.episode ?? null,
          airingAt: schedule.airingAt ?? null,
          airingAtDate: schedule.airingAt
            ? new Date(schedule.airingAt * 1000).toISOString()
            : null,
        },
      });
    }

    const response: CatalogResponse = {
      results: [...deduped.values()],
      currentPage: pageInfo?.currentPage ?? safePage,
      perPage: pageInfo?.perPage ?? safePerPage,
      hasNextPage: Boolean(pageInfo?.hasNextPage),
      totalPages: pageInfo?.lastPage ?? 0,
      appliedFormat: "all",
    };

    catalogCache.set(cacheKey, response, config.CACHE_TTL.LATEST_UPDATED_MS);
    return response;
  } catch (error) {
    if (isAbortError(error)) throw error;
    const stale = catalogCache.getStale(cacheKey);
    if (stale) return stale;
    throw error;
  }
}
