import config from "@/config/app.config";
import { MediaSeason, type AnimeResult } from "@/types/anilist";
import type {
  HomepageAnime,
  HomepageData,
  LatestEpisodeAnime,
  SpotlightAnime,
} from "@/types/homepage";
import { postToAniList } from "@/services/anilist/client";
import {
  MemoryTtlCache,
  readLocalCache,
  readSessionCache,
  removeLocalCache,
  removeSessionCache,
  writeLocalCache,
} from "@/utils/cache";
import { isAbortError } from "@/utils/errors";
import { saveTrendingSearchesFromHomepage } from "@/utils/searchStorage";

const HOMEPAGE_CACHE_KEY = "animekun:homepage:v1";
const memoryCache = new MemoryTtlCache<HomepageData>(2);
let buildInFlight: Promise<HomepageData> | null = null;

const HOMEPAGE_QUERY = `
query Homepage($season: MediaSeason, $seasonYear: Int, $now: Int!) {
  spotlight: Page(page: 1, perPage: 10) {
    media(type: ANIME, sort: [TRENDING_DESC], format_in: [TV, TV_SHORT], isAdult: false) {
      ...SpotlightCard
    }
  }

  trending: Page(page: 1, perPage: 20) {
    media(type: ANIME, sort: [TRENDING_DESC], format_in: [TV, TV_SHORT], isAdult: false) {
      ...AnimeCard
    }
  }

  topByDay: Page(page: 1, perPage: 10) {
    media(type: ANIME, sort: [TRENDING_DESC], status: RELEASING, format_in: [TV, TV_SHORT], isAdult: false) {
      ...AnimeCard
    }
  }

  topByWeek: Page(page: 1, perPage: 10) {
    media(type: ANIME, sort: [POPULARITY_DESC], status: RELEASING, format_in: [TV, TV_SHORT], isAdult: false) {
      ...AnimeCard
    }
  }

  topByMonth: Page(page: 1, perPage: 10) {
    media(type: ANIME, sort: [SCORE_DESC], status: RELEASING, format_in: [TV, TV_SHORT], isAdult: false) {
      ...AnimeCard
    }
  }

  mostWatched: Page(page: 1, perPage: 24) {
    media(type: ANIME, sort: [TRENDING_DESC], format_in: [TV, TV_SHORT], isAdult: false) {
      ...AnimeCard
    }
  }

  mostPopular: Page(page: 1, perPage: 24) {
    media(type: ANIME, sort: [POPULARITY_DESC], format_in: [TV, TV_SHORT], isAdult: false) {
      ...AnimeCard
    }
  }

  topRated: Page(page: 1, perPage: 24) {
    media(type: ANIME, sort: [SCORE_DESC], format_in: [TV, TV_SHORT], isAdult: false) {
      ...AnimeCard
    }
  }

  thisSeasonPopular: Page(page: 1, perPage: 24) {
    media(
      type: ANIME
      season: $season
      seasonYear: $seasonYear
      sort: [POPULARITY_DESC]
      format_in: [TV, TV_SHORT]
      isAdult: false
    ) {
      ...AnimeCard
    }
  }

  latestEpisodes: Page(page: 1, perPage: 50) {
    airingSchedules(notYetAired: false, airingAt_lesser: $now, sort: [TIME_DESC]) {
      episode
      airingAt
      media {
        ...AnimeCard
      }
    }
  }
}

fragment SpotlightCard on Media {
  ...AnimeCard
  description
}

fragment AnimeCard on Media {
  id
  idMal
  title {
    romaji
    english
    native
    userPreferred
  }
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
      siteUrl
    }
  }
  siteUrl
}
`;

interface RawMediaPage {
  media?: RawMedia[] | null;
}

interface RawAiringSchedule {
  episode?: number | null;
  airingAt?: number | null;
  media?: RawMedia | null;
}

interface RawAiringSchedulePage {
  airingSchedules?: RawAiringSchedule[] | null;
}

interface RawHomepageData {
  spotlight?: RawMediaPage | null;
  trending?: RawMediaPage | null;
  topByDay?: RawMediaPage | null;
  topByWeek?: RawMediaPage | null;
  topByMonth?: RawMediaPage | null;
  mostWatched?: RawMediaPage | null;
  mostPopular?: RawMediaPage | null;
  topRated?: RawMediaPage | null;
  thisSeasonPopular?: RawMediaPage | null;
  latestEpisodes?: RawAiringSchedulePage | null;
}

interface RawMedia {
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
    nodes?: AnimeResult["studios"] | null;
  } | null;
  siteUrl?: string | null;
}

function getCurrentSeason(): { season: MediaSeason; year: number } {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();

  if (month <= 3) return { season: MediaSeason.WINTER, year };
  if (month <= 6) return { season: MediaSeason.SPRING, year };
  if (month <= 9) return { season: MediaSeason.SUMMER, year };

  return { season: MediaSeason.FALL, year };
}

function emptyDate(): AnimeResult["startDate"] {
  return { year: null, month: null, day: null };
}

function toHomepageAnime(media: RawMedia | null | undefined): HomepageAnime | null {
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
    startDate: media.startDate ?? emptyDate(),
    endDate: media.endDate ?? emptyDate(),
    trailer: media.trailer ?? null,
    studios: media.studios?.nodes ?? [],
    siteUrl: media.siteUrl ?? null,
  };
}

function toSpotlightAnime(media: RawMedia | null | undefined): SpotlightAnime | null {
  const anime = toHomepageAnime(media);
  if (!anime) return null;

  return {
    ...anime,
    description: media?.description ?? null,
  };
}

function getHomepageResults(page: RawMediaPage | null | undefined): HomepageAnime[] {
  return (page?.media ?? [])
    .map(toHomepageAnime)
    .filter((anime): anime is HomepageAnime => anime !== null);
}

function getSpotlightResults(page: RawMediaPage | null | undefined): SpotlightAnime[] {
  const withBanner = (page?.media ?? [])
    .map(toSpotlightAnime)
    .filter((anime): anime is SpotlightAnime => anime !== null && Boolean(anime.bannerImage));

  if (withBanner.length >= 6) {
    return withBanner.slice(0, 8);
  }

  return (page?.media ?? [])
    .map(toSpotlightAnime)
    .filter((anime): anime is SpotlightAnime => anime !== null)
    .slice(0, 8);
}

function getLatestEpisodeResults(
  page: RawAiringSchedulePage | null | undefined
): LatestEpisodeAnime[] {
  const results = new Map<number, LatestEpisodeAnime>();

  for (const schedule of page?.airingSchedules ?? []) {
    const anime = toHomepageAnime(schedule.media);
    if (!anime || anime.isAdult || results.has(anime.id)) continue;

    results.set(anime.id, {
      ...anime,
      latestEpisode: {
        episode: schedule.episode ?? null,
        airingAt: schedule.airingAt ?? null,
        airingAtDate: schedule.airingAt
          ? new Date(schedule.airingAt * 1000).toISOString()
          : null,
      },
    });

    if (results.size >= 24) break;
  }

  return [...results.values()];
}

async function buildHomepageData(): Promise<HomepageData> {
  const nowMs = Date.now();
  const nowSeconds = Math.floor(nowMs / 1000);
  const { season, year } = getCurrentSeason();

  const raw = await postToAniList<RawHomepageData>(HOMEPAGE_QUERY, {
    season,
    seasonYear: year,
    now: nowSeconds,
  });

  return {
    spotlight: getSpotlightResults(raw.spotlight),
    trending: getHomepageResults(raw.trending),
    topByTime: {
      byDay: getHomepageResults(raw.topByDay),
      byWeek: getHomepageResults(raw.topByWeek),
      byMonth: getHomepageResults(raw.topByMonth),
    },
    mostWatched: {
      title: "Most Watched",
      results: getHomepageResults(raw.mostWatched),
    },
    mostPopular: {
      title: "Most Popular",
      results: getHomepageResults(raw.mostPopular),
    },
    latestEpisodes: {
      title: "Latest Episodes",
      results: getLatestEpisodeResults(raw.latestEpisodes),
    },
    topRated: {
      title: "Top Rated",
      results: getHomepageResults(raw.topRated),
    },
    thisSeasonPopular: {
      title: "Popular This Season",
      results: getHomepageResults(raw.thisSeasonPopular),
    },
    generatedAt: new Date(nowMs).toISOString(),
    cacheExpiresAt: nowMs + config.CACHE_TTL.HOMEPAGE_MS,
  };
}

function isValidHomepageData(data: unknown): data is HomepageData {
  if (!data || typeof data !== "object") return false;
  const candidate = data as Partial<HomepageData>;
  return (
    Array.isArray(candidate.spotlight) &&
    Array.isArray(candidate.trending) &&
    typeof candidate.topByTime === "object" &&
    candidate.topByTime !== null &&
    typeof candidate.mostPopular === "object" &&
    candidate.mostPopular !== null &&
    typeof candidate.topRated === "object" &&
    candidate.topRated !== null &&
    typeof candidate.thisSeasonPopular === "object" &&
    candidate.thisSeasonPopular !== null &&
    typeof candidate.latestEpisodes === "object" &&
    candidate.latestEpisodes !== null
  );
}

export function clearHomepageCache(): void {
  memoryCache.clear();
  buildInFlight = null;
  removeLocalCache(HOMEPAGE_CACHE_KEY);
  removeSessionCache(HOMEPAGE_CACHE_KEY);
}

export async function getHomepageData(signal?: AbortSignal): Promise<HomepageData> {
  const freshMemory = memoryCache.getFresh(HOMEPAGE_CACHE_KEY);
  if (freshMemory) {
    saveTrendingSearchesFromHomepage(freshMemory.trending);
    return freshMemory;
  }

  const localCached = readLocalCache<HomepageData>(HOMEPAGE_CACHE_KEY);
  const sessionCached = !localCached
    ? readSessionCache<HomepageData>(HOMEPAGE_CACHE_KEY)
    : null;
  const persistentCached =
    localCached && isValidHomepageData(localCached.data)
      ? localCached
      : sessionCached && isValidHomepageData(sessionCached.data)
        ? sessionCached
        : null;

  if (persistentCached && Date.now() < persistentCached.expiresAt) {
    memoryCache.set(
      HOMEPAGE_CACHE_KEY,
      persistentCached.data,
      persistentCached.expiresAt - Date.now()
    );
    if (!localCached) {
      writeLocalCache(
        HOMEPAGE_CACHE_KEY,
        persistentCached.data,
        persistentCached.expiresAt
      );
    }
    saveTrendingSearchesFromHomepage(persistentCached.data.trending);
    return persistentCached.data;
  }

  if (!buildInFlight) {
    buildInFlight = buildHomepageData().finally(() => {
      buildInFlight = null;
    });
  }

  try {
    const data = await buildInFlight;
    memoryCache.set(HOMEPAGE_CACHE_KEY, data, config.CACHE_TTL.HOMEPAGE_MS);
    writeLocalCache(HOMEPAGE_CACHE_KEY, data, data.cacheExpiresAt);
    saveTrendingSearchesFromHomepage(data.trending);
    if (signal?.aborted) return data;
    return data;
  } catch (err) {
    if (isAbortError(err)) throw err;
    const stale =
      memoryCache.getStale(HOMEPAGE_CACHE_KEY) ?? persistentCached?.data ?? null;
    if (stale) {
      saveTrendingSearchesFromHomepage(stale.trending);
      return stale;
    }
    throw err;
  }
}
