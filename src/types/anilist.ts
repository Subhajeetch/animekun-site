export enum MediaFormat {
  TV = "TV",
  TV_SHORT = "TV_SHORT",
  MOVIE = "MOVIE",
  SPECIAL = "SPECIAL",
  OVA = "OVA",
  ONA = "ONA",
  MUSIC = "MUSIC",
}

export enum MediaStatus {
  FINISHED = "FINISHED",
  RELEASING = "RELEASING",
  NOT_YET_RELEASED = "NOT_YET_RELEASED",
  CANCELLED = "CANCELLED",
  HIATUS = "HIATUS",
}

export enum MediaSeason {
  WINTER = "WINTER",
  SPRING = "SPRING",
  SUMMER = "SUMMER",
  FALL = "FALL",
}

export enum RelationType {
  ADAPTATION = "ADAPTATION",
  PREQUEL = "PREQUEL",
  SEQUEL = "SEQUEL",
  PARENT = "PARENT",
  SIDE_STORY = "SIDE_STORY",
  CHARACTER = "CHARACTER",
  SUMMARY = "SUMMARY",
  ALTERNATIVE = "ALTERNATIVE",
  SPIN_OFF = "SPIN_OFF",
  OTHER = "OTHER",
  SOURCE = "SOURCE",
  COMPILATION = "COMPILATION",
  CONTAINS = "CONTAINS",
}

export enum MediaSort {
  ID = "ID",
  TITLE_ROMAJI = "TITLE_ROMAJI",
  TITLE_ENGLISH = "TITLE_ENGLISH",
  SCORE = "SCORE",
  SCORE_DESC = "SCORE_DESC",
  POPULARITY = "POPULARITY",
  POPULARITY_DESC = "POPULARITY_DESC",
  TRENDING = "TRENDING",
  TRENDING_DESC = "TRENDING_DESC",
  EPISODES = "EPISODES",
  EPISODES_DESC = "EPISODES_DESC",
  START_DATE = "START_DATE",
  START_DATE_DESC = "START_DATE_DESC",
  END_DATE = "END_DATE",
  END_DATE_DESC = "END_DATE_DESC",
  FAVOURITES = "FAVOURITES",
  FAVOURITES_DESC = "FAVOURITES_DESC",
  SEARCH_MATCH = "SEARCH_MATCH",
  UPDATED_AT_DESC = "UPDATED_AT_DESC",
}

export interface AnimeTitle {
  romaji: string | null;
  english: string | null;
  native: string | null;
  userPreferred?: string | null;
}

export interface AnimeCoverImage {
  extraLarge?: string | null;
  large: string | null;
  medium: string | null;
  color: string | null;
}

export interface FuzzyDate {
  year: number | null;
  month: number | null;
  day: number | null;
}

export type AnimeDate = FuzzyDate;

export interface AnimeStudio {
  id: number;
  name: string;
  isAnimationStudio: boolean;
  siteUrl?: string | null;
}

export interface AnimeTrailer {
  id: string | null;
  site: string | null;
  thumbnail: string | null;
}

export interface AnimeTag {
  name: string;
  description: string | null;
  rank: number;
  isMediaSpoiler: boolean;
  isGeneralSpoiler: boolean;
}

export interface AnimeCharacterName {
  full: string | null;
  native: string | null;
}

export interface AnimeCharacterImage {
  large: string | null;
  medium: string | null;
}

export interface AnimeCharacter {
  id: number;
  name: AnimeCharacterName;
  image: AnimeCharacterImage;
  description: string | null;
  gender: string | null;
  siteUrl: string | null;
  voiceActor: {
    id: number;
    name: { full: string | null; native: string | null };
    image: { large: string | null };
    languageV2: string | null;
  } | null;
  role: "MAIN" | "SUPPORTING" | "BACKGROUND";
}

export interface AnimeExternalLink {
  id: number;
  url: string;
  site: string;
  type: string | null;
  icon: string | null;
  color: string | null;
}

export interface AnimeStreamingEpisode {
  title: string | null;
  thumbnail: string | null;
  url: string | null;
  site: string | null;
}

export interface RelatedAnime {
  id: number;
  title: AnimeTitle;
  coverImage: AnimeCoverImage;
  format: MediaFormat | null;
  status: MediaStatus | null;
  episodes: number | null;
  season: MediaSeason | null;
  seasonYear: number | null;
  relationType: RelationType;
}

export interface AnimeRanking {
  rank: number;
  type: string;
  format: string;
  year: number | null;
  season: string | null;
  allTime: boolean;
  context: string;
}

export interface AiringEpisode {
  id: number;
  episode: number;
  airingAt: number;
  airingAtDate: Date | string;
  timeUntilAiring: number;
  hasAired: boolean;
}

export interface AiringSchedulePage {
  pageInfo: {
    total: number;
    currentPage: number;
    lastPage: number;
    hasNextPage: boolean;
    perPage: number;
  };
  episodes: AiringEpisode[];
}

export interface AnimeDetails {
  id: number;
  idMal: number | null;
  title: AnimeTitle;
  synonyms: string[];
  description: string | null;
  coverImage: AnimeCoverImage;
  bannerImage: string | null;
  trailer: AnimeTrailer | null;
  nextAiringEpisode: AiringEpisode | null;
  airingSchedule: AiringSchedulePage;
  format: MediaFormat | null;
  status: MediaStatus | null;
  season: MediaSeason | null;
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
  rankings: AnimeRanking[];
  genres: string[];
  tags: AnimeTag[];
  relations: RelatedAnime[];
  studios: AnimeStudio[];
  producers: AnimeStudio[];
  characters: AnimeCharacter[];
  externalLinks: AnimeExternalLink[];
  streamingEpisodes: AnimeStreamingEpisode[];
  siteUrl: string | null;
}

export interface SearchAnimesParams {
  query: string;
  genres?: string[];
  tags?: string[];
  year?: number;
  season?: MediaSeason;
  formats?: MediaFormat[];
  status?: MediaStatus;
  sort?: MediaSort[];
  isAdult?: boolean;
  page?: number;
  perPage?: number;
}

export interface AnimeResult {
  id: number;
  idMal: number | null;
  title: AnimeTitle;
  description: string | null;
  coverImage: AnimeCoverImage;
  bannerImage: string | null;
  format: MediaFormat | null;
  status: MediaStatus | null;
  season: MediaSeason | null;
  seasonYear: number | null;
  episodes: number | null;
  duration: number | null;
  genres: string[];
  tags: Array<{ name: string; rank: number }>;
  averageScore: number | null;
  popularity: number | null;
  favourites: number | null;
  isAdult: boolean;
  startDate: AnimeDate;
  endDate: AnimeDate;
  trailer: AnimeTrailer | null;
  studios: AnimeStudio[];
  siteUrl: string | null;
}

export interface PageInfo {
  total: number;
  currentPage: number;
  lastPage: number;
  hasNextPage: boolean;
  perPage: number;
}

export interface SearchAnimesResult {
  pageInfo: PageInfo;
  results: AnimeResult[];
}
