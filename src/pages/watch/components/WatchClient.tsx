import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { LoaderCircle, House, ChevronRight } from "lucide-react";
import VideoPlayer from "@/pages/watch/components/VideoPlayer";
import ServerSelector from "@/pages/watch/components/ServerSelector";
import EpisodeList from "@/pages/watch/components/EpisodeList";
import MusicBars from "@/pages/watch/components/PlayBars";
import NextAiringBanner from "@/pages/watch/components/NextAirBanner";
import AdBlockerNotice from "@/pages/watch/components/AdBlockerNotice";
import WatchListButton from "@/components/common/WatchListButton";
import type {
  AnimeEpisodesResponse,
  EpisodeData,
  Server,
  StoredAnimeSnapshot,
} from "@/types/watch";
import type { AiringEpisode } from "@/types/anilist";
import { getServers } from "@/utils/getServers";
import {
  getWatchedEpisodes,
  markEpisodeWatched,
  getCurrentEpisode,
  setCurrentEpisode,
  getLanguage,
  setLanguage,
  getPreferredServer,
  recordWatchHistory,
  updateWatchHistoryProgress,
} from "@/utils/watchStorage";
import { getAnimeEpisodes } from "@/services/episodes/aniZip.service";
import { isAbortError, notifyApiError } from "@/utils/errors";

interface WatchClientProps {
  anilistId: string;
  animeTitle: string;
  animeCover?: string;
  animeSlug: string;
  malId?: number;
  tmdbId?: number;
  tmdbSeason?: number;
  nextAirEpisode?: AiringEpisode | null;
  animeSnapshot?: StoredAnimeSnapshot;
}

type LoadingState = "idle" | "loading" | "success" | "error";

const PROGRESS_WRITE_INTERVAL_MS = 10_000;

function selectDefaultServer(builtServers: {
  mal: Server[];
  anilist: Server[];
  tmdb: Server[];
}): Server | undefined {
  const all = [
    ...builtServers.anilist,
    ...builtServers.mal,
    ...builtServers.tmdb,
  ];
  const preferred = getPreferredServer(all.map((s) => s.id));
  const defaultServer =
    builtServers.mal.find((s) => s.id === "megaplay.buzz.mal") ??
    builtServers.anilist.find((s) => s.id === "megaplay.buzz.ani") ??
    builtServers.mal[0] ??
    builtServers.anilist[0] ??
    builtServers.tmdb[0];

  const chosen = preferred
    ? all.find((s) => s.id === preferred) ?? defaultServer
    : defaultServer;

  if (chosen?.isStatic) return chosen;
  return defaultServer?.isStatic ? defaultServer : undefined;
}

function getEpisodeTitle(ep: EpisodeData, num: number): string {
  return ep.title?.en ?? ep.nameTvdb ?? `Episode ${num}`;
}

export default function WatchClient({
  anilistId,
  animeTitle,
  animeCover,
  animeSlug,
  malId,
  tmdbId,
  tmdbSeason,
  nextAirEpisode,
  animeSnapshot,
}: WatchClientProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();

  const [episodesData, setEpisodesData] = useState<AnimeEpisodesResponse | null>(null);
  const [loadingState, setLoadingState] = useState<LoadingState>("loading");
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [currentEpisode, setCurrentEpisodeState] = useState<number | null>(null);
  const [currentEpisodeData, setCurrentEpisodeData] = useState<EpisodeData | null>(null);
  const [language, setLang] = useState<"sub" | "dub">("sub");
  const [watchedEpisodes, setWatchedEpisodes] = useState<number[]>([]);

  const [selectedServerId, setSelectedServerId] = useState<string | null>(null);
  const [playerUrl, setPlayerUrl] = useState<string | null>(null);

  const lastProgressWriteRef = useRef<number>(0);
  const leftColRef = useRef<HTMLDivElement>(null);
  const [leftColHeight, setLeftColHeight] = useState<number | null>(null);

  const resolvedSnapshot = useMemo<StoredAnimeSnapshot>(() => {
    if (animeSnapshot) return animeSnapshot;
    const numericId = Number(anilistId);
    return {
      id: Number.isFinite(numericId) ? numericId : 0,
      idMal: malId ?? null,
      slug: animeSlug,
      title: {
        romaji: animeTitle,
        english: animeTitle,
        native: null,
        userPreferred: animeTitle,
      },
      coverImage: {
        extraLarge: animeCover ?? null,
        large: animeCover ?? null,
        medium: animeCover ?? null,
        color: null,
      },
      bannerImage: null,
      format: null,
      status: null,
      season: null,
      seasonYear: null,
      episodes: null,
      duration: null,
      genres: [],
      averageScore: null,
      popularity: null,
      favourites: null,
      isAdult: false,
      startDate: { year: null, month: null, day: null },
      endDate: { year: null, month: null, day: null },
      trailer: null,
      studios: [],
      siteUrl: null,
    };
  }, [animeSnapshot, anilistId, animeTitle, animeCover, animeSlug, malId]);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") {
      setLeftColHeight(null);
      return;
    }

    const lgQuery = window.matchMedia("(min-width: 1024px)");
    if (!lgQuery) {
      setLeftColHeight(null);
      return;
    }

    const updateHeight = () => {
      if (!lgQuery.matches) {
        setLeftColHeight(null);
        return;
      }

      if (leftColRef.current) {
        setLeftColHeight(leftColRef.current.offsetHeight);
      }
    };

    updateHeight();

    const observer = new ResizeObserver(updateHeight);
    if (leftColRef.current) {
      observer.observe(leftColRef.current);
    }

    lgQuery.addEventListener("change", updateHeight);
    window.addEventListener("resize", updateHeight);

    return () => {
      observer.disconnect();
      lgQuery.removeEventListener("change", updateHeight);
      window.removeEventListener("resize", updateHeight);
    };
  }, []);

  const regularEpisodes = useMemo(() => {
    if (!episodesData?.episodes) return [];
    return Object.values(episodesData.episodes)
      .filter((ep) => {
        if (ep.type && ep.type !== "Regular Episode") return false;
        if (Number.isNaN(Number(ep.episode))) return false;
        if (
          nextAirEpisode?.episode != null &&
          Number(ep.episode) >= nextAirEpisode.episode
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => Number(a.episode) - Number(b.episode));
  }, [episodesData, nextAirEpisode]);

  const mappings = episodesData?.mappings;
  const resolvedMalId = malId ?? mappings?.mal_id;
  const resolvedTmdbId =
    tmdbId ??
    (typeof mappings?.themoviedb_id === "number"
      ? mappings.themoviedb_id
      : mappings?.themoviedb_id?.tv ?? mappings?.themoviedb_id?.movie);
  const resolvedTmdbSeason = tmdbSeason ?? mappings?.season?.tmdb ?? 1;

  const servers = useMemo(() => {
    if (currentEpisode == null) {
      return { anilist: [], mal: [], tmdb: [] };
    }
    return getServers({
      anilistId,
      malId: resolvedMalId,
      tmdbId: resolvedTmdbId,
      tmdbSeason: resolvedTmdbSeason,
      tmdbEpisode: currentEpisode,
      episodeNumber: currentEpisode,
      language,
    });
  }, [
    anilistId,
    resolvedMalId,
    resolvedTmdbId,
    resolvedTmdbSeason,
    currentEpisode,
    language,
  ]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingState("loading");
    setFetchError(null);
    setEpisodesData(null);
    setCurrentEpisodeState(null);
    setCurrentEpisodeData(null);
    setSelectedServerId(null);
    setPlayerUrl(null);

    getAnimeEpisodes(anilistId, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setEpisodesData(data);
        setLoadingState("success");
      })
      .catch((err) => {
        if (isAbortError(err) || controller.signal.aborted) return;
        const friendly = notifyApiError(err, "episodes");
        setFetchError(friendly || "Failed to load episodes");
        setLoadingState("error");
      });

    return () => controller.abort();
  }, [anilistId]);

  const initEpisode = useCallback(
    (ep: EpisodeData, num: number, lang: "sub" | "dub") => {
      setCurrentEpisodeState(num);
      setCurrentEpisodeData(ep);

      const builtServers = getServers({
        anilistId,
        malId: resolvedMalId,
        tmdbId: resolvedTmdbId,
        tmdbSeason: resolvedTmdbSeason,
        tmdbEpisode: num,
        episodeNumber: num,
        language: lang,
      });

      const server = selectDefaultServer(builtServers);
      if (server) {
        setSelectedServerId(server.id);
        setPlayerUrl(server.url);
      }

      setCurrentEpisode(anilistId, num);
      markEpisodeWatched(anilistId, num);
      setWatchedEpisodes(getWatchedEpisodes(anilistId));
      recordWatchHistory({
        anime: resolvedSnapshot,
        episode: num,
        episodeTitle: getEpisodeTitle(ep, num),
        language: lang,
        serverId: server?.id ?? null,
        serverName: server?.name ?? null,
      });
    },
    [
      anilistId,
      resolvedMalId,
      resolvedSnapshot,
      resolvedTmdbId,
      resolvedTmdbSeason,
    ]
  );

  useEffect(() => {
    if (loadingState !== "success" || !regularEpisodes.length) return;

    const savedLang = getLanguage(anilistId);
    setLang(savedLang);

    const watched = getWatchedEpisodes(anilistId);
    setWatchedEpisodes(watched);

    const urlEp = searchParams.get("episode");
    const savedEp = getCurrentEpisode(anilistId);
    const parsedUrlEp = urlEp ? Number.parseInt(urlEp, 10) : Number.NaN;
    const targetNum = Number.isFinite(parsedUrlEp) ? parsedUrlEp : savedEp ?? 1;

    const epData =
      regularEpisodes.find((e) => Number(e.episode) === targetNum) ??
      regularEpisodes[0];

    if (!epData) return;

    const resolvedNum = Number(epData.episode);

    if (!urlEp || Number(urlEp) !== resolvedNum) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("episode", String(resolvedNum));
      navigate(`${pathname}?${params.toString()}`, { replace: true });
    }

    initEpisode(epData, resolvedNum, savedLang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingState, regularEpisodes.length]);

  const handleEpisodeSelect = useCallback(
    (ep: EpisodeData, num: number) => {
      setCurrentEpisodeState(num);
      setCurrentEpisodeData(ep);
      setPlayerUrl(null);
      setSelectedServerId(null);
      lastProgressWriteRef.current = 0;

      const params = new URLSearchParams(searchParams.toString());
      params.set("episode", String(num));
      navigate(`${pathname}?${params.toString()}`, { replace: true });

      setCurrentEpisode(anilistId, num);
      markEpisodeWatched(anilistId, num);
      setWatchedEpisodes(getWatchedEpisodes(anilistId));

      const builtServers = getServers({
        anilistId,
        malId: resolvedMalId,
        tmdbId: resolvedTmdbId,
        tmdbSeason: resolvedTmdbSeason,
        tmdbEpisode: num,
        episodeNumber: num,
        language,
      });

      const server = selectDefaultServer(builtServers);
      if (server) {
        setSelectedServerId(server.id);
        setPlayerUrl(server.url);
      }

      recordWatchHistory({
        anime: resolvedSnapshot,
        episode: num,
        episodeTitle: getEpisodeTitle(ep, num),
        language,
        serverId: server?.id ?? null,
        serverName: server?.name ?? null,
      });
    },
    [
      anilistId,
      language,
      navigate,
      pathname,
      resolvedMalId,
      resolvedSnapshot,
      resolvedTmdbId,
      resolvedTmdbSeason,
      searchParams,
    ]
  );

  const handleServerSelect = useCallback(
    (server: Server, resolvedUrl: string) => {
      setSelectedServerId(server.id);
      setPlayerUrl(resolvedUrl);

      if (currentEpisode != null) {
        recordWatchHistory({
          anime: resolvedSnapshot,
          episode: currentEpisode,
          episodeTitle: currentEpisodeData
            ? getEpisodeTitle(currentEpisodeData, currentEpisode)
            : `Episode ${currentEpisode}`,
          language,
          serverId: server.id,
          serverName: server.name,
        });
      }
    },
    [currentEpisode, currentEpisodeData, language, resolvedSnapshot]
  );

  const handleLanguageChange = useCallback(
    (lang: "sub" | "dub") => {
      setLang(lang);
      setLanguage(anilistId, lang);

      let matchedServer: Server | undefined;
      if (selectedServerId && currentEpisode != null) {
        const builtServers = getServers({
          anilistId,
          malId: resolvedMalId,
          tmdbId: resolvedTmdbId,
          tmdbSeason: resolvedTmdbSeason,
          tmdbEpisode: currentEpisode,
          episodeNumber: currentEpisode,
          language: lang,
        });
        const all = [
          ...builtServers.anilist,
          ...builtServers.mal,
          ...builtServers.tmdb,
        ];
        matchedServer = all.find((s) => s.id === selectedServerId);
        if (matchedServer?.isStatic) {
          setPlayerUrl(matchedServer.url);
        }
      }

      if (currentEpisode != null) {
        recordWatchHistory({
          anime: resolvedSnapshot,
          episode: currentEpisode,
          episodeTitle: currentEpisodeData
            ? getEpisodeTitle(currentEpisodeData, currentEpisode)
            : `Episode ${currentEpisode}`,
          language: lang,
          serverId: matchedServer?.id ?? selectedServerId,
          serverName: matchedServer?.name ?? null,
        });
      }
    },
    [
      anilistId,
      currentEpisode,
      currentEpisodeData,
      resolvedMalId,
      resolvedSnapshot,
      resolvedTmdbId,
      resolvedTmdbSeason,
      selectedServerId,
    ]
  );

  const handlePlayerProgress = useCallback(
    (progress: { currentTime: number; duration: number; percent: number }) => {
      if (currentEpisode == null) return;
      const now = Date.now();
      if (now - lastProgressWriteRef.current < PROGRESS_WRITE_INTERVAL_MS) {
        return;
      }
      lastProgressWriteRef.current = now;
      updateWatchHistoryProgress(anilistId, currentEpisode, progress);
    },
    [anilistId, currentEpisode]
  );

  const currentIndex = regularEpisodes.findIndex(
    (e) => Number(e.episode) === currentEpisode
  );

  const prevEp = currentIndex > 0 ? regularEpisodes[currentIndex - 1] ?? null : null;
  const nextEp =
    currentIndex >= 0 && currentIndex < regularEpisodes.length - 1
      ? regularEpisodes[currentIndex + 1] ?? null
      : null;

  const epTitle =
    currentEpisodeData?.title?.en ??
    currentEpisodeData?.nameTvdb ??
    (currentEpisode != null ? `Episode ${currentEpisode}` : null);

  const currentServer = useMemo(() => {
    if (!selectedServerId) return null;
    return (
      [...servers.anilist, ...servers.mal, ...servers.tmdb].find(
        (s) => s.id === selectedServerId
      ) ?? null
    );
  }, [selectedServerId, servers]);

  return (
    <div className="lg:px-2">
      <div className="pt-4 pb-2 px-1 hidden lg:block">
        <nav aria-label="Breadcrumb">
          <ol className="flex items-center gap-2 text-[12px] uppercase tracking-widest text-foreground/50">
            <li>
              <Link to="/home" className="hover:text-primary transition-colors">
                <House size={16} />
              </Link>
            </li>
            <li aria-hidden>
              <ChevronRight size={16} />
            </li>
            <li>
              <Link
                to={`/anime/${animeSlug}`}
                className="hover:text-primary transition-colors truncate"
              >
                {animeTitle}
              </Link>
            </li>
            <li aria-hidden>
              <ChevronRight size={16} />
            </li>
            <li className="text-foreground/80 truncate" aria-current="page">
              {epTitle ?? "Watch"}
            </li>
          </ol>
        </nav>
      </div>

      <div className="mb-4">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_460px] gap-4 xl:gap-5 lg:items-stretch">
          <div ref={leftColRef} className="flex flex-col lg:self-start w-full">
            <VideoPlayer
              src={playerUrl}
              currentServer={currentServer}
              animeCover={animeCover}
              title={animeTitle}
              currentEpisode={
                currentEpisodeData?.absoluteEpisodeNumber ?? currentEpisode
              }
              episodeTitle={epTitle ?? undefined}
              handleEpisodeSelect={handleEpisodeSelect}
              prevEp={prevEp}
              nextEp={nextEp}
              loadingState={loadingState}
              onProgress={handlePlayerProgress}
            />

            <div className="flex items-center gap-3 px-2 py-4 border-x border-b">
              <div className="bg-primary/20 p-3 shrink-0">
                <MusicBars className="h-6" barClassName="w-[6px]" />
              </div>

              <div className="flex min-w-0 flex-col flex-1">
                <span className="text-[16px] uppercase tracking-widest text-zinc-500 font-bold mr-auto">
                  {currentEpisode != null ? `Episode ${currentEpisode}` : "Episode"}
                </span>

                <span className="text-[13px] uppercase tracking-widest text-zinc-500 truncate">
                  {epTitle ?? "Select an episode"}
                </span>
              </div>

              <WatchListButton anime={resolvedSnapshot} variant="watch" />
            </div>
          </div>

          <div
            style={leftColHeight ? { height: `${leftColHeight}px` } : undefined}
            className="flex flex-col gap-4 px-2 lg:px-0 lg:sticky lg:top-0 lg:min-h-0"
          >
            <div className="lg:shrink-0">
              <ServerSelector
                servers={servers}
                selectedServerId={selectedServerId}
                language={language}
                malId={resolvedMalId}
                episodeNumber={currentEpisode ?? 1}
                onServerSelect={handleServerSelect}
                onLanguageChange={handleLanguageChange}
              />
            </div>

            <div className="lg:flex-1 lg:min-h-0 flex flex-col gap-2 relative">
              <div className="border border-zinc-800 bg-zinc-900/30 lg:flex-1 lg:flex lg:flex-col lg:min-h-0">
                <EpisodeListWrapper
                  loadingState={loadingState}
                  fetchError={fetchError}
                  regularEpisodes={regularEpisodes}
                  currentEpisode={currentEpisode}
                  watchedEpisodes={watchedEpisodes}
                  onEpisodeSelect={handleEpisodeSelect}
                  nextAirEpisode={nextAirEpisode}
                  noBorder
                />
              </div>
              {nextAirEpisode?.episode && nextAirEpisode?.airingAt && (
                <NextAiringBanner nextAirEpisode={nextAirEpisode} />
              )}
            </div>
          </div>
        </div>
      </div>
      <AdBlockerNotice />
    </div>
  );
}

interface EpisodeListWrapperProps {
  loadingState: LoadingState;
  fetchError: string | null;
  regularEpisodes: EpisodeData[];
  currentEpisode: number | null;
  watchedEpisodes: number[];
  onEpisodeSelect: (ep: EpisodeData, num: number) => void;
  nextAirEpisode?: AiringEpisode | null;
  noBorder?: boolean;
}

function EpisodeListWrapper({
  loadingState,
  fetchError,
  regularEpisodes,
  currentEpisode,
  watchedEpisodes,
  onEpisodeSelect,
  noBorder,
  nextAirEpisode,
}: EpisodeListWrapperProps) {
  if (loadingState === "loading") {
    return (
      <div
        className={`flex gap-2 items-center justify-center py-10 ${
          noBorder ? "" : "border"
        }`}
      >
        <LoaderCircle size={24} className="animate-spin" />
        <p>Please wait...</p>
      </div>
    );
  }

  if (loadingState === "error") {
    return (
      <div
        className={`flex flex-col items-center justify-center py-8 gap-2 ${
          noBorder ? "" : "border border-red-900/40 bg-red-900/10"
        }`}
      >
        <p className="text-xs uppercase tracking-widest text-red-500 font-bold">
          Failed to load episodes
        </p>
        {fetchError && (
          <p className="text-[10px] text-red-400 opacity-70">{fetchError}</p>
        )}
      </div>
    );
  }

  return (
    <div className={`flex flex-col lg:h-full lg:min-h-0 ${noBorder ? "p-2" : ""}`}>
      <EpisodeList
        episodes={regularEpisodes}
        currentEpisode={currentEpisode}
        watchedEpisodes={watchedEpisodes}
        onEpisodeSelect={onEpisodeSelect}
        nextAirEpisode={nextAirEpisode}
      />
    </div>
  );
}
