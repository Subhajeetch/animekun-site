import type {
  AnimeCoverImage,
  AnimeDate,
  AnimeResult,
  AnimeStudio,
  AnimeTitle,
  AnimeTrailer,
  MediaFormat,
  MediaSeason,
  MediaStatus,
  PageInfo,
  SearchAnimesParams,
  SearchAnimesResult,
} from "@/types/anilist";
import { postToAniList } from "@/services/anilist/client";

const SEARCH_QUERY = `
  query SearchAnimes(
    $search: String
    $genre_in: [String]
    $tag_in: [String]
    $seasonYear: Int
    $season: MediaSeason
    $format_in: [MediaFormat]
    $status: MediaStatus
    $sort: [MediaSort]
    $isAdult: Boolean
    $page: Int
    $perPage: Int
  ) {
    Page(page: $page, perPage: $perPage) {
      pageInfo {
        total
        currentPage
        lastPage
        hasNextPage
        perPage
      }
      media(
        search: $search
        type: ANIME
        genre_in: $genre_in
        tag_in: $tag_in
        seasonYear: $seasonYear
        season: $season
        format_in: $format_in
        status: $status
        sort: $sort
        isAdult: $isAdult
      ) {
        id
        idMal
        title {
          romaji
          english
          native
        }
        description(asHtml: false)
        coverImage {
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
        tags {
          name
          rank
        }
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
        studios(isMain: false) {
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

interface RawMedia {
  id: number;
  idMal: number | null;
  title: AnimeTitle;
  description: string | null;
  coverImage: AnimeCoverImage;
  bannerImage: string | null;
  format: string | null;
  status: string | null;
  season: string | null;
  seasonYear: number | null;
  episodes: number | null;
  duration: number | null;
  genres: string[] | null;
  tags: Array<{ name: string; rank: number }> | null;
  averageScore: number | null;
  popularity: number | null;
  favourites: number | null;
  isAdult: boolean;
  startDate: AnimeDate;
  endDate: AnimeDate;
  trailer: AnimeTrailer | null;
  studios: { nodes: AnimeStudio[] } | null;
  siteUrl: string | null;
}

interface RawSearchData {
  Page: {
    pageInfo: PageInfo;
    media: RawMedia[];
  };
}

function mapMedia(raw: RawMedia): AnimeResult {
  return {
    id: raw.id,
    idMal: raw.idMal,
    title: raw.title,
    description: raw.description,
    coverImage: raw.coverImage,
    bannerImage: raw.bannerImage,
    format: (raw.format as MediaFormat) ?? null,
    status: (raw.status as MediaStatus) ?? null,
    season: (raw.season as MediaSeason) ?? null,
    seasonYear: raw.seasonYear,
    episodes: raw.episodes,
    duration: raw.duration,
    genres: raw.genres ?? [],
    tags: raw.tags ?? [],
    averageScore: raw.averageScore,
    popularity: raw.popularity,
    favourites: raw.favourites,
    isAdult: raw.isAdult,
    startDate: raw.startDate,
    endDate: raw.endDate,
    trailer: raw.trailer,
    studios: raw.studios?.nodes ?? [],
    siteUrl: raw.siteUrl,
  };
}

export async function searchAnimes(
  params: SearchAnimesParams,
  signal?: AbortSignal
): Promise<SearchAnimesResult> {
  const {
    query,
    genres,
    tags,
    year,
    season,
    formats,
    status,
    sort,
    isAdult = false,
    page = 1,
    perPage = 20,
  } = params;

  const variables = {
    search: query,
    genre_in: genres?.length ? genres : undefined,
    tag_in: tags?.length ? tags : undefined,
    seasonYear: year ?? undefined,
    season: season ?? undefined,
    format_in: formats?.length ? formats : undefined,
    status: status ?? undefined,
    sort: sort?.length ? sort : undefined,
    isAdult,
    page,
    perPage: Math.min(perPage, 50),
  };

  const data = await postToAniList<RawSearchData>(SEARCH_QUERY, variables, {
    signal,
    retries: 2,
  });

  return {
    pageInfo: data.Page.pageInfo,
    results: (data.Page.media ?? []).map(mapMedia),
  };
}
