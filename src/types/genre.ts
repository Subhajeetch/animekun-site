import type { AnimeResult } from "./anilist";

export type GenreAnimeResult = Omit<AnimeResult, "tags">;

export interface GenreResponse {
  success: boolean;
  results: GenreAnimeResult[];
  currentPage: number;
  perPage: number;
  hasNextPage: boolean;
  totalPages: number;
  sortBy: string;
}
