import type {
  AnimeCoverImage,
  AnimeDate,
  AnimeStudio,
  AnimeTitle,
  AnimeTrailer,
} from "@/types/anilist";

export interface EpisodeData {
  episode: string;
  anidbEid?: string;
  type?: string;
  length?: number | string;
  airdate?: string;
  title?: { en?: string; [key: string]: string | undefined };
  nameTvdb?: string;
  tvdbShowId?: number;
  tvdbId?: number;
  seasonNumber?: number;
  episodeNumber?: number;
  absoluteEpisodeNumber?: number;
  runtime?: number;
  overview?: string;
  image?: string;
  airDate?: string;
}

export interface MappingData {
  type?: string;
  anidb_id?: number;
  anilist_id?: number;
  mal_id?: number;
  themoviedb_id?: number | { tv?: number; movie?: number };
  tvdb_id?: number;
  season?: { tvdb?: number; tmdb?: number };
  [key: string]: unknown;
}

export interface AnimeEpisodesResponse {
  mainTitle?: string;
  title?: { main?: string; en?: string; [key: string]: string | undefined };
  date?: { startDate?: string; endDate?: string };
  episodes: { [key: string]: EpisodeData };
  mappings?: MappingData;
}

export type Language = "sub" | "dub";

export type PlayerEvent =
  | { type: "complete" }
  | { type: "progress"; currentTime: number; duration: number; percent: number };

export type ServerNormalizer = (data: unknown) => PlayerEvent | null;

export interface Server {
  id: string;
  name: string;
  url: string;
  isStatic: boolean;
  category: "anilist" | "mal" | "tmdb";
  normalizer?: ServerNormalizer;
}

export interface ResolvedServer extends Server {
  resolvedUrl?: string;
}

export interface WatchedEpisodes {
  [animeId: string]: number[];
}

export interface CurrentEpisodeMap {
  [animeId: string]: number;
}

export interface StoredAnimeSnapshot {
  id: number;
  idMal: number | null;
  slug: string;
  title: AnimeTitle;
  coverImage: AnimeCoverImage;
  bannerImage: string | null;
  format: string | null;
  status: string | null;
  season: string | null;
  seasonYear: number | null;
  episodes: number | null;
  duration: number | null;
  genres: string[];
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

export type WatchListStatus =
  | "watching"
  | "plan_to_watch"
  | "completed"
  | "on_hold"
  | "dropped";

export interface CustomWatchList {
  id: string;
  name: string;
  createdAt: number;
}

export interface WatchListEntry {
  anime: StoredAnimeSnapshot;
  status: WatchListStatus | null;
  customListIds: string[];
  addedAt: number;
  updatedAt: number;
}

export interface WatchHistoryEpisode {
  episode: number;
  episodeTitle: string | null;
  language: Language;
  serverId: string | null;
  serverName: string | null;
  watchedAt: number;
  progressSeconds?: number;
  durationSeconds?: number;
  percent?: number;
}

export interface WatchHistoryEntry {
  anime: StoredAnimeSnapshot;
  lastEpisode: number;
  lastWatchedAt: number;
  episodes: WatchHistoryEpisode[];
}
