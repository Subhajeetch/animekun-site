import { useCallback, useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import AnimeCard from "@/components/common/AnimeCard";
import SortDropdown from "@/pages/genres/components/SortDropdown";
import GenrePagination from "@/pages/genres/components/GenrePagination";
import GenreErrorOptions from "@/pages/genres/components/GenreErrorOptions";
import GenreLoading from "@/pages/genres/components/GenreLoading";
import { genreMap } from "@/utils/genreMap";
import { getGenreData } from "@/services/anilist/genre.service";
import type { GenreResponse } from "@/types/genre";
import type { AnimeType } from "@/types/anime-card";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { isAbortError, notifyApiError } from "@/utils/errors";

function formatGenreName(slug: string): string {
  return slug
    .split("-")
    .map((word) =>
      word.toLowerCase() === "fi" ? "Fi" : word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join("-");
}

export default function GenrePage() {
  const { genre = "" } = useParams<{ genre: string }>();
  const [searchParams] = useSearchParams();

  const rawPage = searchParams.get("page");
  const parsedPage = rawPage ? Number.parseInt(rawPage, 10) : 1;
  const currentPage = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;
  const currentSort = searchParams.get("sort-by") || "popularity-desc";
  const perPage = 32;

  const matchedGenre = genreMap.find((g) => g.id === genre.toLowerCase());
  const humanGenreName = matchedGenre ? matchedGenre.display : formatGenreName(genre);

  useDocumentTitle(`Browse Best ${humanGenreName} Anime — AnimeApp`);

  const [data, setData] = useState<GenreResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [retryCount, setRetryCount] = useState(0);

  const handleRetry = useCallback(() => {
    setRetryCount((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!genre) {
      setLoading(false);
      setData(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);

    getGenreData(genre, currentPage, currentSort, perPage, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        if (isAbortError(err) || controller.signal.aborted) return;
        notifyApiError(err, "genre");
        setData(null);
        setLoading(false);
      });

    return () => controller.abort();
  }, [genre, currentPage, currentSort, retryCount]);

  if (loading) {
    return <GenreLoading />;
  }

  if (!data || data.results.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground px-4">
        <div className="text-center">
          <h1 className="text-3xl font-bold mb-4">No Results Found</h1>
          <p className="text-lg text-zinc-400">
            We couldn&apos;t find any anime matching the{" "}
            <span className="font-semibold text-primary">&quot;{humanGenreName}&quot;</span>{" "}
            genre.
          </p>
          <GenreErrorOptions onRetry={handleRetry} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground px-4 md:px-8 lg:px-12 py-6">
      <section className="flex flex-col border-b border-zinc-800 pb-5">
        <div className="flex justify-between items-center gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl md:text-4xl font-black tracking-tight truncate">
              {humanGenreName} Anime
            </h1>
          </div>

          <div className="shrink-0" aria-label="Sorting utilities">
            <SortDropdown currentSort={data.sortBy} />
          </div>
        </div>

        <p className="text-xs md:text-sm text-zinc-400 mt-2" id="genre-description">
          Showing pages of indexed structural titles matching the {humanGenreName} classifications.
        </p>
      </section>

      <section className="mt-8 grid anime-grid gap-4" aria-describedby="genre-description">
        {data.results.map((anime, index) => (
          <article
            key={anime.id}
            className="opacity-0 animate-fade-in-up"
            style={{
              animationDelay: `${index * 35}ms`,
              animationFillMode: "forwards",
            }}
          >
            <AnimeCard anime={anime as unknown as AnimeType} />
          </article>
        ))}
      </section>

      <section className="mt-12 mb-6" aria-label="Navigation controls">
        <GenrePagination
          currentPage={data.currentPage}
          totalPages={data.totalPages}
          currentSort={data.sortBy}
        />
      </section>
    </div>
  );
}
