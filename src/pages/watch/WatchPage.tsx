import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import WatchClient from "@/pages/watch/components/WatchClient";
import AnimeDetailsComponent from "@/pages/watch/components/AnimeDetails";
import WatchPageSkeleton from "@/pages/watch/components/WatchPageSkeleton";
import AnimeErrorState from "@/pages/anime/components/AnimeErrorState";
import NotFoundPage from "@/pages/NotFoundPage";
import { extractIdFromSlug, getAnime } from "@/services/anilist/anime.service";
import type { AnimeDetails } from "@/types/anilist";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { ApiError, isAbortError, notifyApiError } from "@/utils/errors";
import { toAnimeSnapshot } from "@/utils/watchStorage";

export default function WatchPage() {
  const { animeId = "" } = useParams<{ animeId: string }>();
  const id = extractIdFromSlug(animeId);

  const [anime, setAnime] = useState<AnimeDetails | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [notFound, setNotFound] = useState(!id);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const displayTitle = anime
    ? anime.title.english ?? anime.title.romaji ?? anime.title.native ?? "Unknown Anime"
    : "Watch Anime";

  useDocumentTitle(anime ? `Watch ${displayTitle} — AnimeKun` : "Watch — AnimeKun");

  const handleRetry = useCallback(() => {
    setRetryCount((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!id) {
      setNotFound(true);
      setLoading(false);
      setAnime(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setNotFound(false);
    setErrorMsg(null);

    getAnime(id, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setAnime(data);
        setLoading(false);
      })
      .catch((err) => {
        if (isAbortError(err) || controller.signal.aborted) return;
        if (err instanceof ApiError && (err.code === "NOT_FOUND" || err.status === 404)) {
          setNotFound(true);
          setLoading(false);
          return;
        }
        const friendly = notifyApiError(err, "anime");
        setErrorMsg(friendly || "Could not load anime details right now.");
        setLoading(false);
      });

    return () => controller.abort();
  }, [id, retryCount]);

  if (loading) {
    return <WatchPageSkeleton />;
  }

  if (notFound) {
    return <NotFoundPage />;
  }

  if (errorMsg || !anime || !id) {
    return <AnimeErrorState message={errorMsg ?? undefined} onRetry={handleRetry} />;
  }

  const animeSnapshot = toAnimeSnapshot(anime, animeId);

  return (
    <>
      <WatchClient
        anilistId={String(id)}
        animeTitle={displayTitle}
        animeCover={
          anime.coverImage.extraLarge ??
          anime.coverImage.large ??
          anime.coverImage.medium ??
          undefined
        }
        animeSlug={animeId}
        malId={anime.idMal ?? undefined}
        nextAirEpisode={anime.nextAiringEpisode ?? undefined}
        animeSnapshot={animeSnapshot}
      />

      <AnimeDetailsComponent anime={anime} displayTitle={displayTitle} />
    </>
  );
}
