import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { Header } from "@/components/header/header";
import { Toaster } from "@/components/ui/toast";
import AdBlockerNotice from "@/pages/watch/components/AdBlockerNotice";
import NextAiringBanner from "@/pages/watch/components/NextAirBanner";
import WatchClient from "@/pages/watch/components/WatchClient";
import * as animeService from "@/services/anilist/anime.service";
import * as genreService from "@/services/anilist/genre.service";
import * as homepageService from "@/services/anilist/homepage.service";
import * as catalogService from "@/services/anilist/catalog.service";
import * as searchService from "@/services/anilist/search.service";
import * as aniZipService from "@/services/episodes/aniZip.service";
import config from "@/config/app.config";
import { MediaFormat, MediaStatus, type AnimeDetails } from "@/types/anilist";
import { ApiError } from "@/utils/errors";
import {
  getRecentSearches,
  getTrendingSearches,
  saveTrendingSearchesFromHomepage,
} from "@/utils/searchStorage";
import {
  getWatchHistory,
  getWatchListEntry,
  isInWatchList,
  recordWatchHistory,
  toAnimeSnapshot,
} from "@/utils/watchStorage";

function createSampleAnime(
  id = 5114,
  title = "Fullmetal Alchemist: Brotherhood"
): AnimeDetails {
  return {
    id,
    idMal: 5114,
    title: {
      romaji: title,
      english: title,
      native: null,
      userPreferred: title,
    },
    synonyms: [],
    description: "Sample synopsis",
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
    seasonYear: 2009,
    source: null,
    countryOfOrigin: "JP",
    isAdult: false,
    episodes: 64,
    duration: 24,
    chapters: null,
    volumes: null,
    startDate: { year: 2009, month: 4, day: 5 },
    endDate: { year: 2010, month: 7, day: 4 },
    averageScore: 91,
    meanScore: 90,
    popularity: 300000,
    favourites: 150000,
    trending: 10,
    rankings: [],
    genres: ["Action", "Adventure"],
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

describe("UI error toast, header, watch list dropdown, and history checks", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders Header without Login button and places Search on the right side", () => {
    render(
      <MemoryRouter initialEntries={["/home"]}>
        <Header />
      </MemoryRouter>
    );

    expect(screen.queryByRole("button", { name: /login/i })).not.toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("Search anime, movies, and more...")
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open search" })).toBeInTheDocument();
  });

  it("shows a simple error toast when homepage API fails", async () => {
    vi.spyOn(homepageService, "getHomepageData").mockRejectedValueOnce(
      new ApiError("upstream failure", { code: "SERVER", status: 503 })
    );

    render(
      <MemoryRouter initialEntries={["/home"]}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Homepage data is unavailable")).toBeInTheDocument();
    });

    expect(
      screen.getByText("Anime service is temporarily down. Please refresh in a moment.")
    ).toBeInTheDocument();
  });

  it("shows a simple error toast when genre API fails", async () => {
    vi.spyOn(genreService, "getGenreData").mockRejectedValueOnce(
      new ApiError("network failure", { code: "NETWORK" })
    );

    render(
      <MemoryRouter initialEntries={["/genre/action"]}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("No Results Found")).toBeInTheDocument();
    });

    expect(
      screen.getByText(
        "Unable to connect right now. Please check your connection and try again."
      )
    ).toBeInTheDocument();
  });

  it("renders NextAiringBanner safely even when episode fields are missing", () => {
    const { container } = render(
      <NextAiringBanner
        nextAirEpisode={{
          id: 1,
          episode: 0,
          airingAt: 0,
          airingAtDate: "",
          timeUntilAiring: 0,
          hasAired: false,
        }}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it("shows 'Select an episode' instead of '0' and toasts when episodes fail to load", async () => {
    vi.spyOn(aniZipService, "getAnimeEpisodes").mockRejectedValueOnce(
      new ApiError("ani.zip down", { code: "SERVER", status: 502 })
    );

    render(
      <MemoryRouter initialEntries={["/watch/one-piece-21"]}>
        <Routes>
          <Route
            path="/watch/:animeId"
            element={
              <>
                <WatchClient
                  anilistId="21"
                  animeTitle="One Piece"
                  animeSlug="one-piece-21"
                />
                <Toaster />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Failed to load episodes")).toBeInTheDocument();
    });

    expect(screen.getByText("Select an episode")).toBeInTheDocument();
    expect(
      within(screen.getByRole("alert")).getByText(
        "Could not load episodes right now. Please try again later."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/^0$/)).not.toBeInTheDocument();
  });

  it("opens Add to List dropdown, sets default lists & creates custom lists, and filters on /watch-list", async () => {
    const sample = createSampleAnime();
    vi.spyOn(animeService, "getAnime").mockResolvedValue(sample);
    vi.spyOn(aniZipService, "getAnimeEpisodes").mockResolvedValue({
      episodes: {
        "1": { episode: "1", title: { en: "Fullmetal Alchemist" }, type: "Regular Episode" },
      },
      mappings: { mal_id: 5114 },
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={["/anime/fullmetal-alchemist-brotherhood-5114"]}>
        <App />
      </MemoryRouter>
    );

    const addBtn = await screen.findByRole("button", { name: "Add to List" });
    fireEvent.click(addBtn);

    const menu = await screen.findByRole("dialog", { name: "Manage watch lists" });
    fireEvent.click(within(menu).getByRole("menuitemradio", { name: "Watched" }));

    expect(getWatchListEntry(5114)?.status).toBe("completed");
    expect(
      screen.getByRole("button", { name: "Manage list: Watched" })
    ).toBeInTheDocument();

    // Create a custom list inside the dropdown
    fireEvent.click(within(menu).getByRole("button", { name: "Create New List" }));
    const nameInput = within(menu).getByLabelText("New list name");
    fireEvent.change(nameInput, { target: { value: "Peak Action" } });
    fireEvent.click(within(menu).getByRole("button", { name: "Create" }));

    expect(
      within(menu).getByRole("menuitemcheckbox", { name: "Peak Action" })
    ).toHaveAttribute("aria-checked", "true");
    expect(getWatchListEntry(5114)?.customListIds).toHaveLength(1);

    unmount();

    render(
      <MemoryRouter initialEntries={["/watch-list"]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByText("Fullmetal Alchemist: Brotherhood")).toBeInTheDocument();

    // Filter by custom list tab and verify item appears
    fireEvent.click(screen.getByRole("tab", { name: /Peak Action/i }));
    expect(screen.getByText("Fullmetal Alchemist: Brotherhood")).toBeInTheDocument();

    // Remove from custom list only keeps anime in Watched
    fireEvent.click(
      screen.getByRole("button", {
        name: "Remove Fullmetal Alchemist: Brotherhood from Peak Action",
      })
    );
    expect(screen.getByText("No Anime in Peak Action")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Watched/i }));
    expect(screen.getByText("Fullmetal Alchemist: Brotherhood")).toBeInTheDocument();
  });

  it("opens Add to List dropdown and records detailed watch history from WatchPage", async () => {
    const sample = createSampleAnime(21, "One Piece");
    vi.spyOn(animeService, "getAnime").mockResolvedValue(sample);
    vi.spyOn(aniZipService, "getAnimeEpisodes").mockResolvedValue({
      episodes: {
        "1": { episode: "1", title: { en: "I'm Luffy!" }, type: "Regular Episode" },
        "2": { episode: "2", title: { en: "Enter the Great Swordsman!" }, type: "Regular Episode" },
      },
      mappings: { mal_id: 21 },
    });

    render(
      <MemoryRouter initialEntries={["/watch/one-piece-21"]}>
        <App />
      </MemoryRouter>
    );

    const watchAddBtn = await screen.findByRole("button", { name: "Add to List" });
    fireEvent.click(watchAddBtn);

    const menu = await screen.findByRole("dialog", { name: "Manage watch lists" });
    fireEvent.click(within(menu).getByRole("menuitemradio", { name: "Want to Watch" }));

    expect(isInWatchList(21)).toBe(true);
    expect(getWatchListEntry(21)?.status).toBe("plan_to_watch");

    const ep2Btn = await screen.findByRole("option", { name: /Episode 2:/i });
    fireEvent.click(ep2Btn);

    const history = getWatchHistory();
    expect(history).toHaveLength(1);
    expect(history[0]?.anime.id).toBe(21);
    expect(history[0]?.episodes.map((e) => e.episode)).toEqual([2, 1]);
    expect(history[0]?.episodes[0]?.episodeTitle).toBe("Enter the Great Swordsman!");
  });

  it("renders /history sorted by date with smooth collapsible anime cards showing episodes and timestamps", async () => {
    const older = toAnimeSnapshot(createSampleAnime(100, "Bleach"));
    const newer = toAnimeSnapshot(createSampleAnime(200, "Demon Slayer"));

    const olderTime = new Date("2026-12-01T14:30:00Z").getTime();
    const newerTime = new Date("2026-12-04T10:15:00Z").getTime();

    recordWatchHistory({
      anime: older,
      episode: 5,
      episodeTitle: "Beat the Invisible Enemy!",
      language: "sub",
      serverName: "Animekun 1",
      watchedAt: olderTime,
    });

    recordWatchHistory({
      anime: newer,
      episode: 19,
      episodeTitle: "Hinokami",
      language: "dub",
      serverName: "Animekun 2",
      watchedAt: newerTime,
    });

    render(
      <MemoryRouter initialEntries={["/history"]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByText("Watch History")).toBeInTheDocument();

    const headings = screen.getAllByRole("heading", { level: 2 });
    expect(headings.map((h) => h.textContent)).toEqual(["Demon Slayer", "Bleach"]);

    const expandBtn = screen.getByRole("button", { name: "Expand Demon Slayer" });
    expect(expandBtn).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(expandBtn);
    expect(screen.getByRole("button", { name: "Collapse Demon Slayer" })).toHaveAttribute(
      "aria-expanded",
      "true"
    );
    expect(screen.getByText("Hinokami")).toBeInTheDocument();
    expect(screen.getByText("EP 19")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Sort: Newest First/i }));
    fireEvent.click(screen.getByRole("option", { name: "Oldest First" }));

    const headingsAsc = screen.getAllByRole("heading", { level: 2 });
    expect(headingsAsc.map((h) => h.textContent)).toEqual(["Bleach", "Demon Slayer"]);
  });

  it("shows 404 page for invalid anime slugs instead of crashing", async () => {
    render(
      <MemoryRouter initialEntries={["/anime/not-a-valid-slug"]}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("404 - Not Found")).toBeInTheDocument();
    });
  });

  it("redirects root path / cleanly to /home", async () => {
    vi.spyOn(homepageService, "getHomepageData").mockRejectedValueOnce(
      new ApiError("offline", { code: "NETWORK" })
    );

    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Homepage data is unavailable")).toBeInTheDocument();
    });
  });

  it("toasts a simple message when search fails", async () => {
    vi.spyOn(homepageService, "getHomepageData").mockRejectedValueOnce(
      new ApiError("offline", { code: "NETWORK" })
    );
    vi.spyOn(searchService, "searchAnimes").mockRejectedValueOnce(
      new ApiError("rate limit", { code: "RATE_LIMIT", status: 429 })
    );

    render(
      <MemoryRouter initialEntries={["/home"]}>
        <App />
      </MemoryRouter>
    );

    const searchInput = screen.getByPlaceholderText("Search anime, movies, and more...");
    fireEvent.click(searchInput);

    const dialogInput = await screen.findByPlaceholderText("Search anime, anime movies more...");
    fireEvent.change(dialogInput, { target: { value: "bleach" } });

    await waitFor(() => {
      expect(
        screen.getAllByText("Too many requests right now. Please wait a moment and try again.")
          .length
      ).toBeGreaterThan(0);
    });
  });

  it("loads top 3 homepage trending items from localStorage and persists recent searches", async () => {
    const sampleA = createSampleAnime(101, "Frieren: Beyond Journey's End");
    const sampleB = createSampleAnime(102, "Solo Leveling");
    const sampleC = createSampleAnime(103, "One Piece");
    const sampleD = createSampleAnime(104, "Bleach");

    saveTrendingSearchesFromHomepage([
      {
        id: sampleA.id,
        idMal: sampleA.idMal,
        title: sampleA.title,
        coverImage: sampleA.coverImage,
        bannerImage: null,
        format: sampleA.format,
        status: sampleA.status,
        season: sampleA.season,
        seasonYear: sampleA.seasonYear,
        episodes: sampleA.episodes,
        duration: sampleA.duration,
        genres: sampleA.genres,
        averageScore: sampleA.averageScore,
        popularity: sampleA.popularity,
        favourites: sampleA.favourites,
        isAdult: false,
        startDate: sampleA.startDate,
        endDate: sampleA.endDate,
        trailer: null,
        studios: [],
        siteUrl: null,
      },
      {
        id: sampleB.id,
        idMal: sampleB.idMal,
        title: sampleB.title,
        coverImage: sampleB.coverImage,
        bannerImage: null,
        format: sampleB.format,
        status: sampleB.status,
        season: sampleB.season,
        seasonYear: sampleB.seasonYear,
        episodes: sampleB.episodes,
        duration: sampleB.duration,
        genres: sampleB.genres,
        averageScore: sampleB.averageScore,
        popularity: sampleB.popularity,
        favourites: sampleB.favourites,
        isAdult: false,
        startDate: sampleB.startDate,
        endDate: sampleB.endDate,
        trailer: null,
        studios: [],
        siteUrl: null,
      },
      {
        id: sampleC.id,
        idMal: sampleC.idMal,
        title: sampleC.title,
        coverImage: sampleC.coverImage,
        bannerImage: null,
        format: sampleC.format,
        status: sampleC.status,
        season: sampleC.season,
        seasonYear: sampleC.seasonYear,
        episodes: sampleC.episodes,
        duration: sampleC.duration,
        genres: sampleC.genres,
        averageScore: sampleC.averageScore,
        popularity: sampleC.popularity,
        favourites: sampleC.favourites,
        isAdult: false,
        startDate: sampleC.startDate,
        endDate: sampleC.endDate,
        trailer: null,
        studios: [],
        siteUrl: null,
      },
      {
        id: sampleD.id,
        idMal: sampleD.idMal,
        title: sampleD.title,
        coverImage: sampleD.coverImage,
        bannerImage: null,
        format: sampleD.format,
        status: sampleD.status,
        season: sampleD.season,
        seasonYear: sampleD.seasonYear,
        episodes: sampleD.episodes,
        duration: sampleD.duration,
        genres: sampleD.genres,
        averageScore: sampleD.averageScore,
        popularity: sampleD.popularity,
        favourites: sampleD.favourites,
        isAdult: false,
        startDate: sampleD.startDate,
        endDate: sampleD.endDate,
        trailer: null,
        studios: [],
        siteUrl: null,
      },
    ]);

    expect(getTrendingSearches()).toEqual([
      "Frieren: Beyond Journey's End",
      "Solo Leveling",
      "One Piece",
    ]);

    vi.spyOn(searchService, "searchAnimes").mockResolvedValue({
      pageInfo: {
        total: 1,
        currentPage: 1,
        lastPage: 1,
        hasNextPage: false,
        perPage: 20,
      },
      results: [sampleD],
    });

    render(
      <MemoryRouter initialEntries={["/home"]}>
        <Header />
        <Toaster />
      </MemoryRouter>
    );

    // Open search dialog from header input
    fireEvent.click(screen.getByPlaceholderText("Search anime, movies, and more..."));

    // Only first 3 trending items from homepage are shown; no hardcoded defaults
    expect(
      await screen.findByRole("button", { name: "Frieren: Beyond Journey's End" })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Solo Leveling" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "One Piece" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Bleach" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Witch Hat Atelier" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Demon Slayer" })).not.toBeInTheDocument();

    const dialogInput = screen.getByPlaceholderText("Search anime, anime movies more...");
    fireEvent.change(dialogInput, { target: { value: "bleach" } });

    await waitFor(() => {
      expect(getRecentSearches()).toEqual(["bleach"]);
    });

    // Updating the search query and pressing Enter saves updated text immediately
    fireEvent.change(dialogInput, { target: { value: "bleach tybw" } });
    fireEvent.keyDown(dialogInput, { key: "Enter" });

    await waitFor(() => {
      expect(getRecentSearches()).toEqual(["bleach tybw", "bleach"]);
    });

    // Clearing the query shows saved recent searches and allows clearing them
    fireEvent.click(screen.getByRole("button", { name: "Clear search query" }));
    expect(await screen.findByRole("button", { name: "bleach tybw" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "bleach" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(getRecentSearches()).toEqual([]);
    expect(screen.queryByRole("button", { name: "bleach tybw" })).not.toBeInTheDocument();
  });

  it("renders Discord above Instagram with configured links in sidebar drawer", () => {
    render(
      <MemoryRouter initialEntries={["/home"]}>
        <Header />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));

    const discordLink = screen.getByRole("link", { name: "Join our Discord server" });
    const instagramLink = screen.getByRole("link", { name: "Follow us on Instagram" });

    expect(discordLink).toHaveAttribute("href", config.SOCIAL_LINKS.DISCORD);
    expect(discordLink).toHaveAttribute("target", "_blank");
    expect(discordLink).toHaveTextContent("Discord");

    expect(instagramLink).toHaveAttribute("href", config.SOCIAL_LINKS.INSTAGRAM);
    expect(instagramLink).toHaveAttribute("target", "_blank");
    expect(instagramLink).toHaveTextContent("Instagram");

    expect(
      screen.queryByRole("link", { name: "Go to the community section" })
    ).not.toBeInTheDocument();

    const positionMask = discordLink.compareDocumentPosition(instagramLink);
    expect(positionMask & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect(screen.getByRole("link", { name: "View most popular anime" })).toHaveAttribute(
      "href",
      "/most-popular"
    );
    expect(screen.getByRole("link", { name: "View latest updated content" })).toHaveAttribute(
      "href",
      "/latest-updated"
    );
    expect(screen.getByRole("link", { name: "View top 100 anime" })).toHaveAttribute(
      "href",
      "/top-100"
    );
  });

  it("renders Most Popular, Latest Updated, and Top 100 pages with catalog data and error handling", async () => {
    const sampleA = createSampleAnime(1, "Frieren: Beyond Journey's End");
    const sampleB = createSampleAnime(2, "Solo Leveling");

    vi.spyOn(catalogService, "getMostPopularAnime").mockResolvedValue({
      results: [
        {
          ...sampleA,
          coverImage: sampleA.coverImage,
          bannerImage: null,
          format: sampleA.format,
          status: sampleA.status,
          season: null,
          trailer: null,
          studios: [],
          siteUrl: null,
        },
      ],
      currentPage: 1,
      perPage: 32,
      hasNextPage: true,
      totalPages: 5,
      appliedFormat: "all",
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={["/most-popular"]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByRole("heading", { name: "Most Popular Anime" })).toBeInTheDocument();
    expect(screen.getByText("Frieren: Beyond Journey's End")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "TV" })).toBeInTheDocument();
    unmount();

    vi.spyOn(catalogService, "getLatestUpdatedAnime").mockResolvedValue({
      results: [
        {
          ...sampleB,
          coverImage: sampleB.coverImage,
          bannerImage: null,
          format: sampleB.format,
          status: sampleB.status,
          season: null,
          trailer: null,
          studios: [],
          siteUrl: null,
          latestEpisode: {
            episode: 12,
            airingAt: Math.floor(Date.now() / 1000) - 3600,
            airingAtDate: new Date().toISOString(),
          },
        },
      ],
      currentPage: 1,
      perPage: 50,
      hasNextPage: true,
      totalPages: 3,
      appliedFormat: "all",
    });

    const latestView = render(
      <MemoryRouter initialEntries={["/latest-updated"]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByRole("heading", { name: "Latest Updated Anime" })).toBeInTheDocument();
    expect(screen.getByText("EP 12")).toBeInTheDocument();
    latestView.unmount();

    vi.spyOn(catalogService, "getTop100Anime").mockResolvedValue({
      results: [
        {
          ...sampleA,
          coverImage: sampleA.coverImage,
          bannerImage: null,
          format: sampleA.format,
          status: sampleA.status,
          season: null,
          trailer: null,
          studios: [],
          siteUrl: null,
        },
      ],
      currentPage: 1,
      perPage: 25,
      hasNextPage: true,
      totalPages: 4,
      appliedFormat: "all",
    });

    const topView = render(
      <MemoryRouter initialEntries={["/top-100"]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByRole("heading", { name: "Top 100 Anime" })).toBeInTheDocument();
    expect(within(screen.getByRole("main")).getByText("01")).toBeInTheDocument();
    topView.unmount();

    vi.spyOn(catalogService, "getTop100Anime").mockRejectedValueOnce(
      new ApiError("down", { code: "SERVER", status: 503 })
    );

    render(
      <MemoryRouter initialEntries={["/top-100"]}>
        <App />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole("heading", { name: "Could not load Top 100 Anime" })
    ).toBeInTheDocument();
    expect(
      screen.getByText("Unable to load anime list right now. Please try again later.")
    ).toBeInTheDocument();
  });

  it("defaults WatchClient server to megaplay.buzz when localStorage is empty (with or without malId)", async () => {
    localStorage.clear();
    vi.spyOn(aniZipService, "getAnimeEpisodes").mockResolvedValue({
      episodes: {
        "1": { episode: "1", title: { en: "Ep 1" }, type: "Regular Episode" },
      },
      mappings: {},
    });

    // Without malId -> falls back to megaplay.buzz.ani (Animekun 4 on AniList tab)
    const aniOnly = render(
      <MemoryRouter initialEntries={["/watch/solo-leveling-161645"]}>
        <WatchClient
          anilistId="161645"
          animeTitle="Solo Leveling"
          animeSlug="solo-leveling-161645"
        />
      </MemoryRouter>
    );

    const aniOpt = await screen.findByRole("option", { name: /Animekun 4/i });
    expect(aniOpt).toHaveAttribute("aria-selected", "true");
    expect(getWatchHistory()[0]?.episodes[0]?.serverId).toBe("megaplay.buzz.ani");
    aniOnly.unmount();

    // With malId -> defaults to megaplay.buzz.mal (Animekun 1 on MyAnimeList tab)
    localStorage.clear();
    render(
      <MemoryRouter initialEntries={["/watch/solo-leveling-161645"]}>
        <WatchClient
          anilistId="161645"
          malId={52299}
          animeTitle="Solo Leveling"
          animeSlug="solo-leveling-161645"
        />
      </MemoryRouter>
    );

    const malOpt = await screen.findByRole("option", { name: /Animekun 1/i });
    expect(malOpt).toHaveAttribute("aria-selected", "true");
    expect(getWatchHistory()[0]?.episodes[0]?.serverId).toBe("megaplay.buzz.mal");

    // Switching to animeembed.com on MAL saves preference to localStorage and keeps exact URL params
    const animeEmbedMalOpt = screen.getByRole("option", { name: /Animekun 2/i });
    fireEvent.click(animeEmbedMalOpt);
    expect(animeEmbedMalOpt).toHaveAttribute("aria-selected", "true");
    expect(JSON.parse(localStorage.getItem("animekun_server_history") ?? "[]")).toEqual([
      "animeembed.com.mal",
    ]);

    await waitFor(() => {
      const iframe = document.querySelector("iframe");
      expect(iframe).toHaveAttribute(
        "src",
        "https://animeembed.com/embed/mal/52299/1?track=sub&autoPlay=1&accent=54c4b8"
      );
    });

    // Switching to strm.cx on MAL sets exact stream URL + autoplay=1
    const strmMalOpt = screen.getByRole("option", { name: /Animekun 3/i });
    fireEvent.click(strmMalOpt);
    await waitFor(() => {
      const iframe = document.querySelector("iframe");
      expect(iframe).toHaveAttribute(
        "src",
        "https://strm.cx/stream/mal/52299/1/sub?color=54c4b8&autoplay=1"
      );
    });

    // Clicking the icon-only report button in the Servers header opens the Discord dialog without collapsing servers
    const reportBtn = screen.getByRole("button", { name: "Report broken servers" });
    fireEvent.click(reportBtn);

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Report Broken Server")).toBeInTheDocument();
    expect(within(dialog).getByText(/report the broken servers on our Discord/i)).toBeInTheDocument();
    const discordBtn = within(dialog).getByRole("link", { name: /Report on Discord/i });
    expect(discordBtn).toHaveAttribute("href", config.SOCIAL_LINKS.DISCORD);
    expect(discordBtn).toHaveAttribute("target", "_blank");
    expect(screen.getByRole("option", { name: /Animekun 3/i })).toBeInTheDocument();
  });

  it("shows AdBlockerNotice for 10s, respects Got it 24h cooldown, and respects Don't show again", () => {
    vi.useFakeTimers();
    try {
      const baseTime = new Date("2026-12-04T12:00:00Z").getTime();
      vi.setSystemTime(baseTime);

      const first = render(<AdBlockerNotice />);
      expect(screen.getByText("Use ad blockers")).toBeInTheDocument();
      expect(
        screen.getByText(/We don't put ads, but the server does/i)
      ).toBeInTheDocument();

      // Auto-dismisses after 10 seconds + 500ms slide-out transition
      act(() => {
        vi.advanceTimersByTime(10_500);
      });
      expect(screen.queryByText("Use ad blockers")).not.toBeInTheDocument();
      first.unmount();

      // Still shows on next load because neither action button was clicked
      const second = render(<AdBlockerNotice />);
      fireEvent.click(screen.getByRole("button", { name: "Got it" }));
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(screen.queryByText("Use ad blockers")).not.toBeInTheDocument();
      second.unmount();

      // Before 24h passes -> hidden
      vi.setSystemTime(baseTime + 23 * 60 * 60 * 1000);
      const third = render(<AdBlockerNotice />);
      expect(screen.queryByText("Use ad blockers")).not.toBeInTheDocument();
      third.unmount();

      // After 24h passes -> shown again on page load
      vi.setSystemTime(baseTime + 24 * 60 * 60 * 1000 + 1000);
      const fourth = render(<AdBlockerNotice />);
      expect(screen.getByText("Use ad blockers")).toBeInTheDocument();

      // Clicking "Don't show again" permanently suppresses it
      fireEvent.click(screen.getByRole("button", { name: "Don't show again" }));
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(screen.queryByText("Use ad blockers")).not.toBeInTheDocument();
      fourth.unmount();

      vi.setSystemTime(baseTime + 30 * 24 * 60 * 60 * 1000);
      const fifth = render(<AdBlockerNotice />);
      expect(screen.queryByText("Use ad blockers")).not.toBeInTheDocument();
      fifth.unmount();
    } finally {
      vi.useRealTimers();
    }
  });
});
