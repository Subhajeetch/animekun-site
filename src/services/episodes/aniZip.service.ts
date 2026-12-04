import config from "@/config/app.config";
import type { AnimeEpisodesResponse } from "@/types/watch";
import { fetchWithTimeout } from "@/services/anilist/client";
import { MemoryTtlCache } from "@/utils/cache";
import { ApiError, isAbortError } from "@/utils/errors";

const episodesCache = new MemoryTtlCache<AnimeEpisodesResponse>(80);

export function clearEpisodesCache(): void {
  episodesCache.clear();
}

export async function getAnimeEpisodes(
  anilistId: string,
  signal?: AbortSignal
): Promise<AnimeEpisodesResponse> {
  if (!anilistId || !/^\d+$/.test(anilistId) || Number(anilistId) <= 0) {
    throw new ApiError("Invalid anilistId", {
      code: "BAD_REQUEST",
      status: 400,
    });
  }

  const fresh = episodesCache.getFresh(anilistId);
  if (fresh) return fresh;

  try {
    const res = await fetchWithTimeout(
      `${config.ANI_ZIP.URI}?anilist_id=${anilistId}`,
      { method: "GET" },
      config.ANI_ZIP.TIMEOUT_MS,
      signal
    );

    if (!res.ok) {
      throw new ApiError(`Upstream error: ${res.status}`, {
        code:
          res.status === 429
            ? "RATE_LIMIT"
            : res.status === 404
            ? "NOT_FOUND"
            : res.status >= 500
            ? "SERVER"
            : "BAD_REQUEST",
        status: res.status,
      });
    }

    let data: AnimeEpisodesResponse;
    try {
      data = (await res.json()) as AnimeEpisodesResponse;
    } catch {
      throw new ApiError("Invalid JSON received from episode API", {
        code: "SERVER",
      });
    }

    // ani.zip omits the internal `type` field used to separate regular episodes from specials
    const episodes = Object.fromEntries(
      Object.entries(data.episodes ?? {}).map(([key, episode]) => [
        key,
        {
          ...episode,
          episode: String(episode.episode ?? key),
          type: episode.type ?? "Regular Episode",
        },
      ])
    );

    const normalized: AnimeEpisodesResponse = { ...data, episodes };
    episodesCache.set(anilistId, normalized, config.CACHE_TTL.EPISODES_MS);
    return normalized;
  } catch (error) {
    if (isAbortError(error)) throw error;
    const stale = episodesCache.getStale(anilistId);
    if (stale) return stale;
    throw error instanceof ApiError
      ? error
      : new ApiError("Failed to fetch episode data", { code: "UNKNOWN" });
  }
}
