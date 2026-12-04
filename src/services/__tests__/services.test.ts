import { describe, expect, it, vi } from "vitest";
import config from "@/config/app.config";
import { ApiError, getFriendlyErrorMessage, notifyApiError } from "@/utils/errors";
import { clearToasts, toast } from "@/components/ui/toast";
import { extractIdFromSlug, formatFuzzyDate } from "@/services/anilist/anime.service";
import { convertToAniListGenre, getGenreData, validateSortMode } from "@/services/anilist/genre.service";
import { getAnimeEpisodes } from "@/services/episodes/aniZip.service";
import { getHomepageData } from "@/services/anilist/homepage.service";
import {
  getLatestUpdatedAnime,
  getMostPopularAnime,
  getTop100Anime,
  normalizeCatalogFormat,
} from "@/services/anilist/catalog.service";
import { getServers } from "@/utils/getServers";
import { getTrendingSearches } from "@/utils/searchStorage";

describe("errors & toast helpers", () => {
  it("maps error codes to plain-language messages and skips aborted requests", () => {
    expect(
      getFriendlyErrorMessage(new ApiError("timeout", { code: "TIMEOUT" }), "home")
    ).toBe("Unable to connect right now. Please check your connection and try again.");

    expect(
      getFriendlyErrorMessage(new ApiError("rate", { code: "RATE_LIMIT", status: 429 }), "genre")
    ).toBe("Too many requests right now. Please wait a moment and try again.");

    expect(
      getFriendlyErrorMessage(new ApiError("down", { code: "SERVER", status: 503 }), "episodes")
    ).toBe("Could not load episodes right now. Please try again later.");

    const spy = vi.spyOn(toast, "error");
    const aborted = new ApiError("aborted", { code: "ABORTED" });
    expect(notifyApiError(aborted, "home")).toBe("");
    expect(spy).not.toHaveBeenCalled();

    clearToasts();
    notifyApiError(new ApiError("down", { code: "SERVER", status: 500 }), "home");
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe("anime utilities & genre helpers", () => {
  it("extracts positive AniList IDs cleanly from slugs", () => {
    expect(extractIdFromSlug("fullmetal-alchemist-brotherhood-5114")).toBe(5114);
    expect(extractIdFromSlug("21")).toBe(21);
    expect(extractIdFromSlug("bad-slug")).toBeNull();
    expect(extractIdFromSlug("zero-0")).toBeNull();
    expect(extractIdFromSlug(null)).toBeNull();
  });

  it("formats fuzzy dates cleanly", () => {
    expect(formatFuzzyDate({ year: 2009, month: 4, day: 5 })).toBe("Apr 5 2009");
    expect(formatFuzzyDate({ year: 2009, month: null, day: null })).toBe("2009");
    expect(formatFuzzyDate({ year: null, month: null, day: null })).toBeNull();
  });

  it("normalizes genre slugs and sort options", () => {
    expect(convertToAniListGenre("slice-of-life")).toBe("Slice of Life");
    expect(convertToAniListGenre("mahou-shoujo")).toBe("Mahou Shoujo");
    expect(validateSortMode("SCORE-DESC").appliedString).toBe("score-desc");
    expect(validateSortMode("invalid-sort").appliedString).toBe("popularity-desc");
  });

  it("builds server definitions for AniList, MAL, and TMDB without discontinued anipub", () => {
    const subServers = getServers({
      anilistId: 161645,
      malId: 161645,
      tmdbId: 37854,
      tmdbSeason: 1,
      tmdbEpisode: 1,
      episodeNumber: 1,
      language: "sub",
    });

    expect(subServers.anilist.length).toBe(7);
    expect(subServers.mal.length).toBe(3);
    expect(subServers.tmdb.length).toBe(2);
    expect(subServers.tmdb[0]?.url).toContain("/tv/37854/1/1");

    const allIds = [...subServers.anilist, ...subServers.mal].map((s) => s.id);
    expect(allIds).not.toContain("anipub.xyz");

    const aniSubEmbed = subServers.anilist.find((s) => s.id === "animeembed.com.ani");
    expect(aniSubEmbed?.url).toBe(
      "https://animeembed.com/embed/ani/161645/1?track=sub&autoPlay=1&accent=54c4b8"
    );

    const vidyServer = subServers.anilist.find((s) => s.id === "vidy.st");
    expect(vidyServer?.url).toBe(
      "https://www.vidy.st/anime/161645/1?color=54c4b8&nextEpisode=true"
    );

    expect(subServers.anilist.find((s) => s.id === "strm.cx.ani")?.url).toBe(
      "https://strm.cx/stream/anilist/161645/1/sub?color=54c4b8"
    );
    expect(subServers.mal.find((s) => s.id === "strm.cx.mal")?.url).toBe(
      "https://strm.cx/stream/mal/161645/1/sub?color=54c4b8"
    );

    const dubServers = getServers({
      anilistId: 161645,
      malId: 161645,
      episodeNumber: 1,
      language: "dub",
    });
    expect(dubServers.anilist.find((s) => s.id === "animeembed.com.ani")?.url).toBe(
      "https://animeembed.com/embed/ani/161645/1?track=dub&autoPlay=1&accent=54c4b8"
    );
    expect(dubServers.mal.find((s) => s.id === "animeembed.com.mal")?.url).toBe(
      "https://animeembed.com/embed/mal/161645/1?track=dub&autoPlay=1&accent=54c4b8"
    );
    expect(dubServers.anilist.find((s) => s.id === "strm.cx.ani")?.url).toBe(
      "https://strm.cx/stream/anilist/161645/1/dub?color=54c4b8"
    );
    expect(dubServers.mal.find((s) => s.id === "strm.cx.mal")?.url).toBe(
      "https://strm.cx/stream/mal/161645/1/dub?color=54c4b8"
    );
  });
});

describe("client API services", () => {
  it("fetches and normalizes ani.zip episodes cleanly", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          episodes: {
            "1": { episode: 1, title: { en: "Romance Dawn" } },
          },
          mappings: { mal_id: 21, themoviedb_id: { tv: 37854 } },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const data = await getAnimeEpisodes("21");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(data.episodes["1"]?.episode).toBe("1");
    expect(data.episodes["1"]?.type).toBe("Regular Episode");

    // Second call returns cached value without another network hit
    await getAnimeEpisodes("21");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid anilistId before making a network call", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    await expect(getAnimeEpisodes("abc")).rejects.toThrow("Invalid anilistId");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("clamps perPage to AniList 50 cap and fetches genre results cleanly", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            Page: {
              pageInfo: {
                total: 1,
                currentPage: 1,
                perPage: 50,
                lastPage: 1,
                hasNextPage: false,
              },
              media: [
                {
                  id: 1,
                  title: { romaji: "Cowboy Bebop", english: "Cowboy Bebop" },
                  coverImage: { large: "https://example.com/a.jpg", medium: null, color: null },
                  genres: ["Action"],
                  isAdult: false,
                },
              ],
            },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const result = await getGenreData("action", 0, "score-desc", 100);
    expect(result.currentPage).toBe(1);
    expect(result.perPage).toBe(50);
    expect(result.results).toHaveLength(1);

    const body = JSON.parse((fetchMock.mock.calls[0]?.[1]?.body as string) ?? "{}");
    expect(body.variables.perPage).toBe(50);
    expect(body.variables.page).toBe(1);
  });

  it("throws typed ApiError when AniList homepage returns 503 across retries", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      new Response("Service Unavailable", { status: 503 })
    );

    await expect(getHomepageData()).rejects.toMatchObject({
      code: "SERVER",
      status: 503,
    });
  });

  it("caches homepage data for 12h in localStorage and saves top 3 trending anime", async () => {
    localStorage.clear();
    expect(config.CACHE_TTL.HOMEPAGE_MS).toBe(12 * 60 * 60 * 1000);

    const makeRawMedia = (id: number, english: string) => ({
      id,
      idMal: id,
      title: {
        romaji: english,
        english,
        native: null,
        userPreferred: english,
      },
      coverImage: {
        extraLarge: "https://example.com/a.jpg",
        large: "https://example.com/a.jpg",
        medium: null,
        color: null,
      },
      bannerImage: "https://example.com/b.jpg",
      genres: ["Action"],
      isAdult: false,
      startDate: { year: 2024, month: 1, day: 1 },
      endDate: { year: null, month: null, day: null },
    });

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            spotlight: { media: [makeRawMedia(1, "Frieren")] },
            trending: {
              media: [
                makeRawMedia(1, "Frieren"),
                makeRawMedia(2, "Solo Leveling"),
                makeRawMedia(3, "One Piece"),
                makeRawMedia(4, "Bleach"),
              ],
            },
            topByDay: { media: [] },
            topByWeek: { media: [] },
            topByMonth: { media: [] },
            mostWatched: { media: [] },
            mostPopular: { media: [] },
            topRated: { media: [] },
            thisSeasonPopular: { media: [] },
            latestEpisodes: { airingSchedules: [] },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const data = await getHomepageData();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(data.cacheExpiresAt).toBeGreaterThanOrEqual(
      Date.now() + 11 * 60 * 60 * 1000
    );
    expect(getTrendingSearches()).toEqual([
      "Frieren",
      "Solo Leveling",
      "One Piece",
    ]);

    const stored = JSON.parse(localStorage.getItem("animekun:homepage:v1") ?? "null");
    expect(stored).not.toBeNull();
    expect(stored.expiresAt).toBe(data.cacheExpiresAt);
  });

  it("serves valid 12h localStorage homepage cache without fetching again", async () => {
    localStorage.clear();
    const cachedData = {
      spotlight: [],
      trending: [
        {
          id: 10,
          idMal: 10,
          title: {
            romaji: "Dandadan",
            english: "DAN DA DAN",
            native: null,
            userPreferred: "DAN DA DAN",
          },
          coverImage: { extraLarge: null, large: null, medium: null, color: null },
          bannerImage: null,
          format: "TV",
          status: "RELEASING",
          season: null,
          seasonYear: 2024,
          episodes: 12,
          duration: 24,
          genres: [],
          averageScore: 86,
          popularity: 100,
          favourites: 10,
          isAdult: false,
          startDate: { year: 2024, month: 10, day: 1 },
          endDate: { year: null, month: null, day: null },
          trailer: null,
          studios: [],
          siteUrl: null,
        },
      ],
      topByTime: { byDay: [], byWeek: [], byMonth: [] },
      mostWatched: { title: "Most Watched", results: [] },
      mostPopular: { title: "Most Popular", results: [] },
      latestEpisodes: { title: "Latest Episodes", results: [] },
      topRated: { title: "Top Rated", results: [] },
      thisSeasonPopular: { title: "Popular This Season", results: [] },
      generatedAt: new Date().toISOString(),
      cacheExpiresAt: Date.now() + 6 * 60 * 60 * 1000,
    };
    localStorage.setItem(
      "animekun:homepage:v1",
      JSON.stringify({
        data: cachedData,
        expiresAt: cachedData.cacheExpiresAt,
      })
    );

    const fetchMock = vi.spyOn(globalThis, "fetch");
    const result = await getHomepageData();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.trending).toHaveLength(1);
    expect(getTrendingSearches()).toEqual(["DAN DA DAN"]);
  });
});

describe("catalog AniList service (most popular, latest updated, top 100)", () => {
  const makeMedia = (id: number, english: string, isAdult = false) => ({
    id,
    idMal: id,
    title: { romaji: english, english, native: null, userPreferred: english },
    description: "Description",
    coverImage: {
      extraLarge: "https://example.com/a.jpg",
      large: "https://example.com/a.jpg",
      medium: null,
      color: "#22d3ee",
    },
    bannerImage: null,
    format: "TV",
    status: "RELEASING",
    season: null,
    seasonYear: 2024,
    episodes: 12,
    duration: 24,
    genres: ["Action"],
    averageScore: 88,
    popularity: 10000,
    favourites: 500,
    isAdult,
    startDate: { year: 2024, month: 1, day: 1 },
    endDate: { year: null, month: null, day: null },
    trailer: null,
    studios: { nodes: [] },
    siteUrl: null,
  });

  it("fetches most popular anime with format filter and caches cleanly", async () => {
    expect(normalizeCatalogFormat("tv")).toBe("TV");
    expect(normalizeCatalogFormat("invalid")).toBe("all");

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            Page: {
              pageInfo: {
                total: 200,
                currentPage: 1,
                perPage: 32,
                lastPage: 7,
                hasNextPage: true,
              },
              media: [
                makeMedia(1, "Attack on Titan"),
                makeMedia(2, "Skipped Adult", true),
              ],
            },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const res = await getMostPopularAnime({ page: 1, perPage: 32, format: "TV" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.results.map((r) => r.title.english)).toEqual(["Attack on Titan"]);
    expect(res.appliedFormat).toBe("TV");
    expect(res.totalPages).toBe(7);

    const body = JSON.parse((fetchMock.mock.calls[0]?.[1]?.body as string) ?? "{}");
    expect(body.query).toContain("POPULARITY_DESC");
    expect(body.variables.format).toBe("TV");

    await getMostPopularAnime({ page: 1, perPage: 32, format: "TV" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("fetches latest updated airing schedules, deduplicates anime, and omits adult titles", async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            Page: {
              pageInfo: {
                total: 500,
                currentPage: 1,
                perPage: 50,
                lastPage: 10,
                hasNextPage: true,
              },
              airingSchedules: [
                {
                  episode: 12,
                  airingAt: nowSec - 1200,
                  media: makeMedia(10, "Solo Leveling"),
                },
                {
                  episode: 11,
                  airingAt: nowSec - 7200,
                  media: makeMedia(10, "Solo Leveling"),
                },
                {
                  episode: 5,
                  airingAt: nowSec - 3600,
                  media: makeMedia(20, "Hidden Adult", true),
                },
              ],
            },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const res = await getLatestUpdatedAnime({ page: 1, perPage: 50 });
    expect(res.results).toHaveLength(1);
    expect(res.results[0]?.id).toBe(10);
    expect(res.results[0]?.latestEpisode?.episode).toBe(12);

    const body = JSON.parse((fetchMock.mock.calls[0]?.[1]?.body as string) ?? "{}");
    expect(body.query).toContain("airingSchedules");
    expect(body.query).toContain("TIME_DESC");
  });

  it("fetches top 100 anime with SCORE_DESC cap and guards pages beyond 100", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            Page: {
              pageInfo: {
                total: 5000,
                currentPage: 2,
                perPage: 25,
                lastPage: 200,
                hasNextPage: true,
              },
              media: [makeMedia(50, "Frieren")],
            },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const res = await getTop100Anime({ page: 2, perPage: 25 });
    expect(res.totalPages).toBe(4);
    expect(res.currentPage).toBe(2);
    expect(res.hasNextPage).toBe(true);
    expect(res.results).toHaveLength(1);

    const body = JSON.parse((fetchMock.mock.calls[0]?.[1]?.body as string) ?? "{}");
    expect(body.query).toContain("SCORE_DESC");
    expect(body.variables.format).toBeUndefined();

    const outOfRange = await getTop100Anime({ page: 5, perPage: 25 });
    expect(outOfRange.results).toEqual([]);
    expect(outOfRange.totalPages).toBe(4);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
