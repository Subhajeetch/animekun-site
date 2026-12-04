import config from "@/config/app.config";
import type {
  AiringEpisode,
  AiringSchedulePage,
  AnimeCharacter,
  AnimeCoverImage,
  AnimeDetails,
  AnimeExternalLink,
  AnimeRanking,
  AnimeStreamingEpisode,
  AnimeStudio,
  AnimeTag,
  AnimeTitle,
  AnimeTrailer,
  FuzzyDate,
  MediaFormat,
  MediaSeason,
  MediaStatus,
  RelatedAnime,
  RelationType,
} from "@/types/anilist";
import { postToAniList } from "@/services/anilist/client";
import { MemoryTtlCache } from "@/utils/cache";
import { ApiError, isAbortError } from "@/utils/errors";

const animeDetailCache = new MemoryTtlCache<AnimeDetails>(60);
const inFlightAnimeRequests = new Map<number, Promise<AnimeDetails>>();

const GET_ANIME_QUERY = `
  query GetAnimeDetails($id: Int!) {
    Media(id: $id, type: ANIME) {
      id
      idMal
      title {
        romaji
        english
        native
        userPreferred
      }
      synonyms
      description(asHtml: false)
      coverImage {
        extraLarge
        large
        medium
        color
      }
      bannerImage
      trailer {
        id
        site
        thumbnail
      }
      format
      status
      season
      seasonYear
      source
      countryOfOrigin
      isAdult
      episodes
      duration
      chapters
      volumes
      startDate { year month day }
      endDate   { year month day }
      averageScore
      meanScore
      popularity
      favourites
      trending

      nextAiringEpisode {
        id
        episode
        airingAt
        timeUntilAiring
      }

      airingSchedule(page: 1, perPage: 50, notYetAired: false) {
        pageInfo {
          total
          currentPage
          lastPage
          hasNextPage
          perPage
        }
        nodes {
          id
          episode
          airingAt
          timeUntilAiring
        }
      }

      rankings {
        rank
        type
        format
        year
        season
        allTime
        context
      }
      genres
      tags {
        name
        description
        rank
        isMediaSpoiler
        isGeneralSpoiler
      }
      relations {
        edges {
          relationType
          node {
            id
            title { romaji english native userPreferred }
            coverImage { extraLarge large medium color }
            format
            status
            episodes
            season
            seasonYear
          }
        }
      }
      studios {
        edges {
          isMain
          node {
            id
            name
            isAnimationStudio
            siteUrl
          }
        }
      }
      characters(sort: [ROLE, ID], perPage: 24) {
        edges {
          role
          voiceActors(language: JAPANESE, sort: RELEVANCE) {
            id
            name { full native }
            image { large }
            languageV2
          }
          node {
            id
            name { full native }
            image { large medium }
            description(asHtml: false)
            gender
            siteUrl
          }
        }
      }
      externalLinks {
        id
        url
        site
        type
        icon
        color
      }
      streamingEpisodes {
        title
        thumbnail
        url
        site
      }
      siteUrl
    }
  }
`;

const GET_AIRING_PAGE_QUERY = `
  query GetAiringPage($id: Int!, $page: Int!) {
    Media(id: $id, type: ANIME) {
      episodes
      nextAiringEpisode {
        id
        episode
        airingAt
        timeUntilAiring
      }
      airingSchedule(page: $page, perPage: 50, notYetAired: false) {
        pageInfo {
          total
          currentPage
          lastPage
          hasNextPage
          perPage
        }
        nodes {
          id
          episode
          airingAt
          timeUntilAiring
        }
      }
    }
  }
`;

interface RawAiringNode {
  id: number;
  episode: number;
  airingAt: number;
  timeUntilAiring: number;
}

interface RawPageInfo {
  total: number;
  currentPage: number;
  lastPage: number;
  hasNextPage: boolean;
  perPage: number;
}

interface RawAiringSchedule {
  pageInfo: RawPageInfo;
  nodes: RawAiringNode[];
}

interface RawNextAiringEpisode {
  id: number;
  episode: number;
  airingAt: number;
  timeUntilAiring: number;
}

interface RawRelationEdge {
  relationType: string;
  node: {
    id: number;
    title: AnimeTitle;
    coverImage: AnimeCoverImage;
    format: string | null;
    status: string | null;
    episodes: number | null;
    season: string | null;
    seasonYear: number | null;
  };
}

interface RawStudioEdge {
  isMain: boolean;
  node: {
    id: number;
    name: string;
    isAnimationStudio: boolean;
    siteUrl: string | null;
  };
}

interface RawCharacterEdge {
  role: "MAIN" | "SUPPORTING" | "BACKGROUND";
  voiceActors: Array<{
    id: number;
    name: { full: string | null; native: string | null };
    image: { large: string | null };
    languageV2: string | null;
  }>;
  node: {
    id: number;
    name: { full: string | null; native: string | null };
    image: { large: string | null; medium: string | null };
    description: string | null;
    gender: string | null;
    siteUrl: string | null;
  };
}

interface RawMedia {
  id: number;
  idMal: number | null;
  title: AnimeTitle;
  synonyms: string[] | null;
  description: string | null;
  coverImage: AnimeCoverImage;
  bannerImage: string | null;
  trailer: AnimeTrailer | null;
  format: string | null;
  status: string | null;
  season: string | null;
  seasonYear: number | null;
  source: string | null;
  countryOfOrigin: string | null;
  isAdult: boolean;
  episodes: number | null;
  duration: number | null;
  chapters: number | null;
  volumes: number | null;
  startDate: FuzzyDate;
  endDate: FuzzyDate;
  averageScore: number | null;
  meanScore: number | null;
  popularity: number | null;
  favourites: number | null;
  trending: number | null;
  nextAiringEpisode: RawNextAiringEpisode | null;
  airingSchedule: RawAiringSchedule | null;
  rankings: AnimeRanking[] | null;
  genres: string[] | null;
  tags: AnimeTag[] | null;
  relations: { edges: RawRelationEdge[] } | null;
  studios: { edges: RawStudioEdge[] } | null;
  characters: { edges: RawCharacterEdge[] } | null;
  externalLinks: AnimeExternalLink[] | null;
  streamingEpisodes: AnimeStreamingEpisode[] | null;
  siteUrl: string | null;
}

interface RawAiringPageMedia {
  episodes: number | null;
  nextAiringEpisode: RawNextAiringEpisode | null;
  airingSchedule: RawAiringSchedule;
}

function mapAiringNode(node: RawAiringNode): AiringEpisode {
  return {
    id: node.id,
    episode: node.episode,
    airingAt: node.airingAt,
    airingAtDate: new Date(node.airingAt * 1000),
    timeUntilAiring: node.timeUntilAiring,
    hasAired: node.timeUntilAiring <= 0,
  };
}

function mapMedia(raw: RawMedia): AnimeDetails {
  const studios: AnimeStudio[] = [];
  const producers: AnimeStudio[] = [];

  for (const edge of raw.studios?.edges ?? []) {
    const studio: AnimeStudio = { ...edge.node };
    if (edge.isMain) {
      studios.push(studio);
    } else {
      producers.push(studio);
    }
  }

  const relations: RelatedAnime[] = (raw.relations?.edges ?? []).map((edge) => ({
    id: edge.node.id,
    title: edge.node.title,
    coverImage: edge.node.coverImage,
    format: (edge.node.format as MediaFormat) ?? null,
    status: (edge.node.status as MediaStatus) ?? null,
    episodes: edge.node.episodes,
    season: (edge.node.season as MediaSeason) ?? null,
    seasonYear: edge.node.seasonYear,
    relationType: edge.relationType as RelationType,
  }));

  const characters: AnimeCharacter[] = (raw.characters?.edges ?? []).map((edge) => ({
    id: edge.node.id,
    name: edge.node.name,
    image: edge.node.image,
    description: edge.node.description,
    gender: edge.node.gender,
    siteUrl: edge.node.siteUrl,
    role: edge.role,
    voiceActor: edge.voiceActors[0] ?? null,
  }));

  const nextAiringEpisode: AiringEpisode | null = raw.nextAiringEpisode
    ? mapAiringNode(raw.nextAiringEpisode)
    : null;

  const airingSchedule: AiringSchedulePage = raw.airingSchedule
    ? {
        pageInfo: raw.airingSchedule.pageInfo,
        episodes: raw.airingSchedule.nodes.map(mapAiringNode),
      }
    : {
        pageInfo: {
          total: 0,
          currentPage: 1,
          lastPage: 1,
          hasNextPage: false,
          perPage: 50,
        },
        episodes: [],
      };

  return {
    id: raw.id,
    idMal: raw.idMal,
    title: raw.title,
    synonyms: raw.synonyms ?? [],
    description: raw.description,
    coverImage: raw.coverImage,
    bannerImage: raw.bannerImage,
    trailer: raw.trailer,
    format: (raw.format as MediaFormat) ?? null,
    status: (raw.status as MediaStatus) ?? null,
    season: (raw.season as MediaSeason) ?? null,
    seasonYear: raw.seasonYear,
    source: raw.source,
    countryOfOrigin: raw.countryOfOrigin,
    isAdult: raw.isAdult,
    episodes: raw.episodes,
    duration: raw.duration,
    chapters: raw.chapters,
    volumes: raw.volumes,
    startDate: raw.startDate,
    endDate: raw.endDate,
    averageScore: raw.averageScore,
    meanScore: raw.meanScore,
    popularity: raw.popularity,
    favourites: raw.favourites,
    trending: raw.trending,
    nextAiringEpisode,
    airingSchedule,
    rankings: raw.rankings ?? [],
    genres: raw.genres ?? [],
    tags: raw.tags ?? [],
    relations,
    studios,
    producers,
    characters,
    externalLinks: raw.externalLinks ?? [],
    streamingEpisodes: raw.streamingEpisodes ?? [],
    siteUrl: raw.siteUrl,
  };
}

export function formatFuzzyDate(date: FuzzyDate): string | null {
  if (!date.year) return null;
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const month = date.month ? months[date.month - 1] : null;
  return [month, date.day, date.year].filter(Boolean).join(" ");
}

export function extractIdFromSlug(slug: string | undefined | null): number | null {
  if (!slug || typeof slug !== "string") return null;
  const lastDash = slug.lastIndexOf("-");
  const tail = lastDash === -1 ? slug : slug.slice(lastDash + 1);
  if (!/^\d+$/.test(tail)) return null;
  const id = Number.parseInt(tail, 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function clearAnimeDetailCache(): void {
  animeDetailCache.clear();
  inFlightAnimeRequests.clear();
}

export async function getAnime(
  id: number,
  signal?: AbortSignal
): Promise<AnimeDetails> {
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError(`Invalid anime ID: "${id}".`, {
      code: "NOT_FOUND",
      status: 404,
      retryable: false,
    });
  }

  const cacheKey = String(id);
  const fresh = animeDetailCache.getFresh(cacheKey);
  if (fresh) return fresh;

  let pending = inFlightAnimeRequests.get(id);
  if (!pending) {
    pending = (async () => {
      const data = await postToAniList<{ Media: RawMedia | null }>(
        GET_ANIME_QUERY,
        { id }
      );
      if (!data.Media) {
        throw new ApiError(`Anime with ID ${id} was not found.`, {
          code: "NOT_FOUND",
          status: 404,
          retryable: false,
        });
      }
      const mapped = mapMedia(data.Media);
      animeDetailCache.set(cacheKey, mapped, config.CACHE_TTL.ANIME_DETAIL_MS);
      return mapped;
    })().finally(() => {
      inFlightAnimeRequests.delete(id);
    });
    inFlightAnimeRequests.set(id, pending);
  }

  try {
    const result = await pending;
    if (signal?.aborted) {
      throw new ApiError("Request cancelled", { code: "ABORTED" });
    }
    return result;
  } catch (error) {
    if (isAbortError(error)) throw error;
    if (error instanceof ApiError && error.code === "NOT_FOUND") throw error;
    const stale = animeDetailCache.getStale(cacheKey);
    if (stale) return stale;
    throw error;
  }
}

export interface EpisodesResult {
  totalEpisodes: number | null;
  nextAiringEpisode: AiringEpisode | null;
  episodes: AiringEpisode[];
}

export async function getEpisodes(
  id: number,
  signal?: AbortSignal
): Promise<EpisodesResult> {
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError(`Invalid anime ID: "${id}".`, {
      code: "NOT_FOUND",
      status: 404,
      retryable: false,
    });
  }

  const page1Data = await postToAniList<{ Media: RawAiringPageMedia | null }>(
    GET_AIRING_PAGE_QUERY,
    { id, page: 1 },
    { signal }
  );

  if (!page1Data.Media) {
    throw new ApiError(`Anime with ID ${id} was not found.`, {
      code: "NOT_FOUND",
      status: 404,
      retryable: false,
    });
  }

  const {
    episodes: totalEpisodes,
    nextAiringEpisode: rawNext,
    airingSchedule: firstSchedule,
  } = page1Data.Media;

  const { lastPage, hasNextPage } = firstSchedule.pageInfo;
  const allNodes: RawAiringNode[] = [...firstSchedule.nodes];

  if (hasNextPage && lastPage > 1) {
    const remainingPages = Array.from(
      { length: lastPage - 1 },
      (_, i) => i + 2
    );

    const pageResults = await Promise.all(
      remainingPages.map((page) =>
        postToAniList<{ Media: RawAiringPageMedia | null }>(
          GET_AIRING_PAGE_QUERY,
          { id, page },
          { signal }
        )
      )
    );

    for (const result of pageResults) {
      const nodes = result.Media?.airingSchedule?.nodes;
      if (nodes) {
        allNodes.push(...nodes);
      }
    }
  }

  const seen = new Set<number>();
  const episodes: AiringEpisode[] = [];

  for (const node of allNodes) {
    if (!seen.has(node.id)) {
      seen.add(node.id);
      episodes.push(mapAiringNode(node));
    }
  }

  episodes.sort((a, b) => a.episode - b.episode);

  return {
    totalEpisodes,
    nextAiringEpisode: rawNext ? mapAiringNode(rawNext) : null,
    episodes,
  };
}
