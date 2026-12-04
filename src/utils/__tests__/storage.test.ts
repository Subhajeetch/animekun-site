import { beforeEach, describe, expect, it } from "vitest";
import { MediaFormat, MediaStatus, type AnimeDetails } from "@/types/anilist";
import type { HomepageAnime } from "@/types/homepage";
import {
  RECENT_SEARCHES_KEY,
  TRENDING_SEARCHES_KEY,
  addRecentSearch,
  clearRecentSearches,
  getRecentSearches,
  getTrendingSearches,
  saveTrendingSearchesFromHomepage,
} from "@/utils/searchStorage";
import {
  AD_BLOCKER_COOLDOWN_MS,
  clearWatchHistory,
  clearWatchList,
  createCustomList,
  deleteCustomList,
  dismissAdBlockerGotIt,
  dismissAdBlockerPermanently,
  getCustomLists,
  getWatchHistory,
  getWatchList,
  getWatchListEntry,
  isInWatchList,
  recordWatchHistory,
  removeFromWatchList,
  removeHistoryAnime,
  removeHistoryEpisode,
  setAnimeWatchStatus,
  shouldShowAdBlockerNotice,
  toAnimeSnapshot,
  toggleAnimeInCustomList,
  toggleWatchList,
  updateWatchHistoryProgress,
} from "@/utils/watchStorage";

function makeAnimeDetails(id: number, englishTitle: string): AnimeDetails {
  return {
    id,
    idMal: id * 10,
    title: {
      romaji: englishTitle,
      english: englishTitle,
      native: null,
      userPreferred: englishTitle,
    },
    synonyms: [],
    description: "Test anime",
    coverImage: {
      extraLarge: "https://example.com/cover.jpg",
      large: "https://example.com/cover.jpg",
      medium: null,
      color: "#22d3ee",
    },
    bannerImage: null,
    trailer: null,
    nextAiringEpisode: null,
    airingSchedule: {
      pageInfo: {
        total: 0,
        currentPage: 1,
        lastPage: 1,
        hasNextPage: false,
        perPage: 50,
      },
      episodes: [],
    },
    format: MediaFormat.TV,
    status: MediaStatus.FINISHED,
    season: null,
    seasonYear: 2024,
    source: null,
    countryOfOrigin: "JP",
    isAdult: false,
    episodes: 24,
    duration: 24,
    chapters: null,
    volumes: null,
    startDate: { year: 2024, month: 1, day: 1 },
    endDate: { year: 2024, month: 6, day: 1 },
    averageScore: 88,
    meanScore: 87,
    popularity: 1000,
    favourites: 100,
    trending: 5,
    rankings: [],
    genres: ["Action"],
    tags: [],
    relations: [],
    studios: [],
    producers: [],
    characters: [],
    externalLinks: [],
    streamingEpisodes: [],
    siteUrl: null,
  };
}

describe("watchStorage — default & custom lists + watch history", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("supports status lists, custom lists, filtering, and safe deletion", () => {
    const zelda = toAnimeSnapshot(makeAnimeDetails(1, "Zeta Show"));
    const alpha = toAnimeSnapshot(makeAnimeDetails(2, "Alpha Show"));

    expect(isInWatchList(1)).toBe(false);
    setAnimeWatchStatus(zelda, "plan_to_watch");
    setAnimeWatchStatus(alpha, "completed");

    expect(getWatchList("recent", "plan_to_watch")).toHaveLength(1);
    expect(getWatchList("recent", "completed")).toHaveLength(1);

    // Switching status moves entry cleanly without duplicating
    setAnimeWatchStatus(zelda, "watching");
    expect(getWatchList("recent", "plan_to_watch")).toHaveLength(0);
    expect(getWatchList("recent", "watching")).toHaveLength(1);

    // Custom list creation validation
    expect(createCustomList("   ")).toEqual({ ok: false, reason: "empty" });
    expect(createCustomList("Watched")).toEqual({ ok: false, reason: "duplicate" });
    const created = createCustomList("Peak Fiction");
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    expect(createCustomList("peak fiction")).toEqual({
      ok: false,
      reason: "duplicate",
    });

    // Assign anime to custom list while preserving status
    toggleAnimeInCustomList(zelda, created.list.id);
    const zeldaEntry = getWatchListEntry(1);
    expect(zeldaEntry?.status).toBe("watching");
    expect(zeldaEntry?.customListIds).toEqual([created.list.id]);
    expect(getWatchList("recent", created.list.id)).toHaveLength(1);

    // Deleting custom list keeps status intact
    deleteCustomList(created.list.id);
    expect(getCustomLists()).toHaveLength(0);
    expect(getWatchListEntry(1)?.status).toBe("watching");
    expect(getWatchListEntry(1)?.customListIds).toEqual([]);

    // Title sorting & clearing
    const byTitle = getWatchList("title");
    expect(byTitle.map((e) => e.anime.title.english)).toEqual([
      "Alpha Show",
      "Zeta Show",
    ]);

    removeFromWatchList(1);
    expect(isInWatchList(1)).toBe(false);
    expect(toggleWatchList(alpha)).toBe(false);
    clearWatchList();
    expect(getWatchList()).toHaveLength(0);
  });

  it("migrates legacy watch list entries seamlessly to Want to Watch", () => {
    const legacyAnime = toAnimeSnapshot(makeAnimeDetails(99, "Legacy Show"));
    localStorage.setItem(
      "animekun_watch_list",
      JSON.stringify({
        "99": { anime: legacyAnime, addedAt: 1_700_000_000_000 },
      })
    );

    const entries = getWatchList();
    expect(entries).toHaveLength(1);
    expect(entries[0]?.status).toBe("plan_to_watch");
    expect(entries[0]?.customListIds).toEqual([]);
  });

  it("records detailed watch history, sorts by date, updates progress, and removes cleanly", () => {
    const olderAnime = toAnimeSnapshot(makeAnimeDetails(10, "Older Anime"));
    const newerAnime = toAnimeSnapshot(makeAnimeDetails(20, "Newer Anime"));

    recordWatchHistory({
      anime: olderAnime,
      episode: 1,
      episodeTitle: "Pilot",
      language: "sub",
      serverId: "megaplay.buzz.mal",
      serverName: "Animekun 1",
      watchedAt: 1_700_000_000_000,
    });

    recordWatchHistory({
      anime: newerAnime,
      episode: 3,
      episodeTitle: "Showdown",
      language: "dub",
      serverId: "animeembed.com.mal",
      serverName: "Animekun 2",
      watchedAt: 1_700_100_000_000,
    });

    recordWatchHistory({
      anime: newerAnime,
      episode: 4,
      episodeTitle: "Aftermath",
      language: "sub",
      serverId: "megaplay.buzz.mal",
      serverName: "Animekun 1",
      watchedAt: 1_700_200_000_000,
    });

    updateWatchHistoryProgress(20, 4, {
      currentTime: 600,
      duration: 1200,
      percent: 0,
    });

    const desc = getWatchHistory("desc");
    expect(desc.map((e) => e.anime.id)).toEqual([20, 10]);
    expect(desc[0]?.lastEpisode).toBe(4);
    expect(desc[0]?.episodes.map((ep) => ep.episode)).toEqual([4, 3]);
    expect(desc[0]?.episodes[0]?.percent).toBe(50);
    expect(desc[0]?.episodes[0]?.serverName).toBe("Animekun 1");

    const asc = getWatchHistory("asc");
    expect(asc.map((e) => e.anime.id)).toEqual([10, 20]);

    removeHistoryEpisode(20, 4);
    const afterEpRemove = getWatchHistory("desc");
    expect(afterEpRemove[0]?.lastEpisode).toBe(3);
    expect(afterEpRemove[0]?.lastWatchedAt).toBe(1_700_100_000_000);

    removeHistoryAnime(10);
    expect(getWatchHistory()).toHaveLength(1);

    clearWatchHistory();
    expect(getWatchHistory()).toHaveLength(0);
  });

  it("handles corrupted localStorage JSON gracefully", () => {
    localStorage.setItem("animekun_watch_list", "{bad json");
    localStorage.setItem("animekun_custom_lists", "{bad json");
    localStorage.setItem("animekun_watch_history", "not-an-object");

    expect(getWatchList()).toEqual([]);
    expect(getCustomLists()).toEqual([]);
    expect(getWatchHistory()).toEqual([]);
  });
});

describe("searchStorage — recent and homepage trending searches", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  function makeHomepageItem(
    id: number,
    english: string | null,
    romaji: string | null
  ): HomepageAnime {
    const details = makeAnimeDetails(id, english ?? romaji ?? "Show");
    return {
      id: details.id,
      idMal: details.idMal,
      title: {
        romaji,
        english,
        native: null,
        userPreferred: english ?? romaji,
      },
      coverImage: details.coverImage,
      bannerImage: null,
      format: details.format,
      status: details.status,
      season: details.season,
      seasonYear: details.seasonYear,
      episodes: details.episodes,
      duration: details.duration,
      genres: details.genres,
      averageScore: details.averageScore,
      popularity: details.popularity,
      favourites: details.favourites,
      isAdult: false,
      startDate: details.startDate,
      endDate: details.endDate,
      trailer: null,
      studios: [],
      siteUrl: null,
    };
  }

  it("persists, trims, deduplicates, caps, and clears recent searches", () => {
    expect(getRecentSearches()).toEqual([]);

    addRecentSearch("   ");
    expect(getRecentSearches()).toEqual([]);

    addRecentSearch("  Bleach  ");
    addRecentSearch("Naruto");
    addRecentSearch("bleach");

    expect(getRecentSearches()).toEqual(["bleach", "Naruto"]);

    for (let i = 1; i <= 10; i++) {
      addRecentSearch(`Anime ${i}`);
    }
    expect(getRecentSearches()).toHaveLength(8);
    expect(getRecentSearches()[0]).toBe("Anime 10");

    clearRecentSearches();
    expect(getRecentSearches()).toEqual([]);
  });

  it("extracts and persists only the first 3 unique trending homepage titles", () => {
    const saved = saveTrendingSearchesFromHomepage([
      makeHomepageItem(1, "Frieren", "Sousou no Frieren"),
      makeHomepageItem(2, null, "Solo Leveling"),
      makeHomepageItem(3, "frieren", "Duplicate Frieren"),
      makeHomepageItem(4, "One Piece", "ONE PIECE"),
      makeHomepageItem(5, "Dandadan", "Dandadan"),
    ]);

    expect(saved).toEqual(["Frieren", "Solo Leveling", "One Piece"]);
    expect(getTrendingSearches()).toEqual(["Frieren", "Solo Leveling", "One Piece"]);
  });

  it("ignores corrupted search localStorage entries safely", () => {
    localStorage.setItem(RECENT_SEARCHES_KEY, "{bad json");
    localStorage.setItem(TRENDING_SEARCHES_KEY, JSON.stringify([123, "  ", null]));

    expect(getRecentSearches()).toEqual([]);
    expect(getTrendingSearches()).toEqual([]);
  });

  it("tracks ad blocker notice 24h cooldown and permanent opt-out in localStorage", () => {
    const start = 1_700_000_000_000;
    expect(shouldShowAdBlockerNotice(start)).toBe(true);

    dismissAdBlockerGotIt(start);
    expect(shouldShowAdBlockerNotice(start + 1000)).toBe(false);
    expect(shouldShowAdBlockerNotice(start + AD_BLOCKER_COOLDOWN_MS - 1)).toBe(false);
    expect(shouldShowAdBlockerNotice(start + AD_BLOCKER_COOLDOWN_MS)).toBe(true);

    dismissAdBlockerPermanently();
    expect(
      shouldShowAdBlockerNotice(start + AD_BLOCKER_COOLDOWN_MS * 365)
    ).toBe(false);

    localStorage.setItem("animekun_ad_blocker_notice", "{corrupt");
    expect(shouldShowAdBlockerNotice(start)).toBe(true);
  });
});
