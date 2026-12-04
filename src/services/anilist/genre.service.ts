import config from "@/config/app.config";
import { MediaSort } from "@/types/anilist";
import type { GenreAnimeResult, GenreResponse } from "@/types/genre";
import { postToAniList } from "@/services/anilist/client";
import { MemoryTtlCache } from "@/utils/cache";
import { isAbortError } from "@/utils/errors";

const genreCache = new MemoryTtlCache<GenreResponse>(80);

const GENRE_QUERY = `
query GetAnimeByGenre($genre: String, $page: Int, $perPage: Int, $sort: [MediaSort]) {
  Page(page: $page, perPage: $perPage) {
    pageInfo {
      total
      currentPage
      perPage
      lastPage
      hasNextPage
    }
    media(type: ANIME, genre: $genre, sort: $sort, isAdult: false) {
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
  }
}
`;

interface RawGenreMedia {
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
  format?: GenreAnimeResult["format"];
  status?: GenreAnimeResult["status"];
  season?: GenreAnimeResult["season"];
  seasonYear?: number | null;
  episodes?: number | null;
  duration?: number | null;
  genres?: string[] | null;
  averageScore?: number | null;
  popularity?: number | null;
  favourites?: number | null;
  isAdult?: boolean | null;
  startDate?: GenreAnimeResult["startDate"] | null;
  endDate?: GenreAnimeResult["endDate"] | null;
  trailer?: GenreAnimeResult["trailer"] | null;
  studios?: {
    nodes?: Array<{
      id: number;
      name: string;
      isAnimationStudio: boolean;
    }> | null;
  } | null;
  siteUrl?: string | null;
}

interface RawGenreData {
  Page?: {
    pageInfo?: {
      total: number;
      currentPage: number;
      perPage: number;
      lastPage: number;
      hasNextPage: boolean;
    };
    media?: RawGenreMedia[] | null;
  } | null;
}

const GENRE_MAP: Record<string, string> = {
  action: "Action",
  "slice-of-life": "Slice of Life",
  adventure: "Adventure",
  comedy: "Comedy",
  drama: "Drama",
  ecchi: "Ecchi",
  fantasy: "Fantasy",
  horror: "Horror",
  "mahou-shoujo": "Mahou Shoujo",
  mecha: "Mecha",
  music: "Music",
  mystery: "Mystery",
  psychological: "Psychological",
  romance: "Romance",
  "sci-fi": "Sci-Fi",
  sports: "Sports",
  supernatural: "Supernatural",
  thriller: "Thriller",
};

export function convertToAniListGenre(id: string): string {
  const normalizedId = id.toLowerCase().trim();
  return (
    GENRE_MAP[normalizedId] ||
    normalizedId
      .split("-")
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ")
  );
}

export function validateSortMode(sortParam: string | undefined): {
  convertedSort: MediaSort[];
  appliedString: string;
} {
  if (!sortParam) {
    return {
      convertedSort: [MediaSort.POPULARITY_DESC],
      appliedString: "popularity-desc",
    };
  }

  const normalizedSort = sortParam.toUpperCase().replace(/-/g, "_");
  if (Object.values(MediaSort).includes(normalizedSort as MediaSort)) {
    return {
      convertedSort: [normalizedSort as MediaSort],
      appliedString: sortParam.toLowerCase(),
    };
  }

  return {
    convertedSort: [MediaSort.POPULARITY_DESC],
    appliedString: "popularity-desc",
  };
}

function toGenreAnimeResult(media: RawGenreMedia | null | undefined): GenreAnimeResult | null {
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

export function clearGenreCache(): void {
  genreCache.clear();
}

export async function getGenreData(
  genreId: string,
  page: number,
  sortBy: string,
  perPage = 32,
  signal?: AbortSignal
): Promise<GenreResponse> {
  const safePage = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
  // AniList caps GraphQL Page(perPage) at 50
  const safePerPage = Number.isFinite(perPage)
    ? Math.min(Math.max(Math.floor(perPage), 10), 50)
    : 24;
  const { convertedSort, appliedString } = validateSortMode(sortBy);

  const normalizedGenre = genreId.toLowerCase().trim();
  const cacheKey = `${normalizedGenre}:${safePage}:${safePerPage}:${appliedString}`;

  const fresh = genreCache.getFresh(cacheKey);
  if (fresh) return fresh;

  const aniListGenre = convertToAniListGenre(genreId);

  try {
    const data = await postToAniList<RawGenreData>(
      GENRE_QUERY,
      {
        genre: aniListGenre,
        page: safePage,
        perPage: safePerPage,
        sort: convertedSort,
      },
      { signal }
    );

    const pageData = data.Page;
    const rawMedia = pageData?.media ?? [];
    const pageInfo = pageData?.pageInfo;

    const results = rawMedia
      .map(toGenreAnimeResult)
      .filter((anime): anime is GenreAnimeResult => anime !== null);

    const response: GenreResponse = {
      success: true,
      results,
      currentPage: pageInfo?.currentPage ?? safePage,
      perPage: pageInfo?.perPage ?? safePerPage,
      hasNextPage: pageInfo?.hasNextPage ?? false,
      totalPages: pageInfo?.lastPage ?? 0,
      sortBy: appliedString,
    };

    genreCache.set(cacheKey, response, config.CACHE_TTL.GENRE_MS);
    return response;
  } catch (error) {
    if (isAbortError(error)) throw error;
    const stale = genreCache.getStale(cacheKey);
    if (stale) return stale;
    throw error;
  }
}
