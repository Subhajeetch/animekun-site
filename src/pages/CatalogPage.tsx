import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import AnimeCard from "@/components/common/AnimeCard";
import HomeAnimeCard from "@/pages/home/components/AnimeCard";
import GenrePagination from "@/pages/genres/components/GenrePagination";
import GenreErrorOptions from "@/pages/genres/components/GenreErrorOptions";
import GenreLoading from "@/pages/genres/components/GenreLoading";
import {
  getLatestUpdatedAnime,
  getMostPopularAnime,
  getTop100Anime,
  normalizeCatalogFormat,
  type CatalogFormatFilter,
  type CatalogKind,
  type CatalogResponse,
} from "@/services/anilist/catalog.service";
import type { HomepageAnime } from "@/types/homepage";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { isAbortError, notifyApiError } from "@/utils/errors";

interface CatalogConfigEntry {
  title: string;
  docTitle: string;
  description: string;
  perPage: number;
  supportsFormatFilter: boolean;
  showRank: boolean;
  fetcher: (
    params: { page: number; format: CatalogFormatFilter },
    signal: AbortSignal
  ) => Promise<CatalogResponse>;
}

const CATALOG_VIEW_CONFIG: Record<CatalogKind, CatalogConfigEntry> = {
  "most-popular": {
    title: "Most Popular Anime",
    docTitle: "Most Popular Anime — AnimeKun",
    description:
      "Most popular anime series and films ranked by total AniList audience popularity.",
    perPage: 32,
    supportsFormatFilter: true,
    showRank: false,
    fetcher: ({ page, format }, signal) =>
      getMostPopularAnime({ page, perPage: 32, format }, signal),
  },
  "latest-updated": {
    title: "Latest Updated Anime",
    docTitle: "Latest Updated Anime — AnimeKun",
    description:
      "Recently aired episodes and ongoing releases ordered from newest broadcast to oldest.",
    perPage: 50,
    supportsFormatFilter: false,
    showRank: false,
    fetcher: ({ page }, signal) =>
      getLatestUpdatedAnime({ page, perPage: 50 }, signal),
  },
  "top-100": {
    title: "Top 100 Anime",
    docTitle: "Top 100 Anime — AnimeKun",
    description:
      "Highest-rated anime on AniList, ordered by average user score from #1 to #100.",
    perPage: 25,
    supportsFormatFilter: true,
    showRank: true,
    fetcher: ({ page, format }, signal) =>
      getTop100Anime({ page, perPage: 25, format }, signal),
  },
};

const FORMAT_OPTIONS: Array<{ value: CatalogFormatFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "TV", label: "TV" },
  { value: "MOVIE", label: "Movies" },
  { value: "OVA", label: "OVA" },
  { value: "ONA", label: "ONA" },
];

function formatRelativeBroadcast(airingAt: number | null | undefined): string | null {
  if (!airingAt) return null;
  const diffSeconds = Math.floor(Date.now() / 1000) - airingAt;
  if (diffSeconds < 60) return "Just now";

  const minutes = Math.floor(diffSeconds / 60);
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;

  return new Date(airingAt * 1000).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export default function CatalogPage({ kind }: { kind: CatalogKind }) {
  const view = CATALOG_VIEW_CONFIG[kind];
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  useDocumentTitle(view.docTitle);

  const rawPage = searchParams.get("page");
  const parsedPage = rawPage ? Number.parseInt(rawPage, 10) : 1;
  const currentPage = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;
  const currentFormat = view.supportsFormatFilter
    ? normalizeCatalogFormat(searchParams.get("format"))
    : "all";

  const [data, setData] = useState<CatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const handleRetry = useCallback(() => {
    setRetryCount((count) => count + 1);
  }, []);

  const handleFormatChange = useCallback(
    (nextFormat: CatalogFormatFilter) => {
      const params = new URLSearchParams();
      if (nextFormat !== "all") {
        params.set("format", nextFormat);
      }
      params.set("page", "1");
      navigate(`/${kind}?${params.toString()}`);
    },
    [kind, navigate]
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);

    view
      .fetcher({ page: currentPage, format: currentFormat }, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setData(res);
        setLoading(false);
      })
      .catch((error) => {
        if (isAbortError(error) || controller.signal.aborted) return;
        notifyApiError(error, "catalog");
        setData(null);
        setFailed(true);
        setLoading(false);
      });

    return () => controller.abort();
  }, [kind, view, currentPage, currentFormat, retryCount]);

  if (loading) {
    return <GenreLoading />;
  }

  if (failed || !data || data.results.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground px-4">
        <div className="text-center max-w-md border border-zinc-800 bg-zinc-950 p-8">
          <p className="mb-2 text-xs font-black uppercase text-red-500">
            {failed ? "Temporary issue" : "Empty page"}
          </p>
          <h1 className="text-2xl md:text-3xl font-bold mb-3">
            {failed ? `Could not load ${view.title}` : "No Results Found"}
          </h1>
          <p className="text-sm text-zinc-400 mb-5">
            {failed
              ? "AniList catalog data could not be loaded right now. Please try again in a moment."
              : `No anime entries matched this page in ${view.title}.`}
          </p>
          <GenreErrorOptions onRetry={handleRetry} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground px-4 md:px-8 lg:px-12 py-6">
      <section className="flex flex-col border-b border-zinc-800 pb-5 gap-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl md:text-4xl font-black tracking-tight truncate">
              {view.title}
            </h1>
            <p className="text-xs md:text-sm text-zinc-400 mt-2" id="catalog-description">
              {view.description}
            </p>
          </div>

          {view.supportsFormatFilter && (
            <div
              className="flex flex-wrap items-center gap-1.5 shrink-0"
              role="group"
              aria-label="Filter by format"
            >
              {FORMAT_OPTIONS.map((option) => {
                const isSelected = currentFormat === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleFormatChange(option.value)}
                    className={[
                      "px-3 py-1.5 text-xs font-bold uppercase tracking-wider border transition-colors cursor-pointer",
                      isSelected
                        ? "border-primary bg-primary/15 text-primary"
                        : "border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700 hover:text-white",
                    ].join(" ")}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="mt-8 grid anime-grid gap-4" aria-describedby="catalog-description">
        {data.results.map((anime, index) => {
          const rank = view.showRank
            ? (data.currentPage - 1) * view.perPage + index + 1
            : undefined;
          const episodeLabel =
            anime.latestEpisode?.episode != null
              ? `EP ${anime.latestEpisode.episode}`
              : null;
          const timeLabel = formatRelativeBroadcast(anime.latestEpisode?.airingAt);

          return (
            <article
              key={anime.id}
              className="opacity-0 animate-fade-in-up"
              style={{
                animationDelay: `${Math.min(index, 24) * 30}ms`,
                animationFillMode: "forwards",
              }}
            >
              {view.showRank ? (
                <HomeAnimeCard
                  anime={anime as unknown as HomepageAnime}
                  variant="poster"
                  rank={rank}
                />
              ) : (
                <div className="relative h-full">
                  <AnimeCard anime={anime} />
                  {episodeLabel && (
                    <span className="pointer-events-none absolute left-0 top-0 border-r border-b border-primary/50 bg-background/90 px-2 py-1 text-[11px] font-black uppercase tracking-wider text-primary">
                      {episodeLabel}
                    </span>
                  )}
                  {timeLabel && (
                    <span className="pointer-events-none absolute right-0 top-0 border-l border-b border-zinc-800 bg-background/85 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-zinc-300">
                      {timeLabel}
                    </span>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </section>

      <section className="mt-12 mb-6" aria-label="Navigation controls">
        <GenrePagination
          currentPage={data.currentPage}
          totalPages={data.totalPages}
        />
      </section>
    </div>
  );
}
