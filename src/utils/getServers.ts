import config from "@/config/app.config";
import type { PlayerEvent, Server, ServerNormalizer } from "@/types/watch";
import { fetchWithTimeout } from "@/services/anilist/client";
import { ApiError } from "@/utils/errors";

interface GetServersParams {
  anilistId?: number | string;
  malId?: number | string;
  tmdbId?: number | string;
  tmdbSeason?: number | string;
  tmdbEpisode?: number | string;
  episodeNumber: number | string;
  language: "sub" | "dub";
}

interface KwikStreamEntry {
  sub?: { url?: string };
  dub?: { url?: string };
}

interface KwikResponse {
  "Kiwi-Stream-360p"?: KwikStreamEntry;
  "Kiwi-Stream-720p"?: KwikStreamEntry;
  "Kiwi-Stream-1080p"?: KwikStreamEntry;
  status?: unknown;
}

const megacloudNormalizer: ServerNormalizer = (data): PlayerEvent | null => {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;

  if (d.channel === "megacloud" && d.event === "complete") {
    return { type: "complete" };
  }

  if (
    d.channel === "megacloud" &&
    d.event === "time" &&
    typeof d.time === "number"
  ) {
    return {
      type: "progress",
      currentTime: d.time,
      duration: typeof d.duration === "number" ? d.duration : 0,
      percent: typeof d.percent === "number" ? d.percent : 0,
    };
  }

  if (d.type === "watching-log" && typeof d.currentTime === "number") {
    return {
      type: "progress",
      currentTime: d.currentTime,
      duration: typeof d.duration === "number" ? d.duration : 0,
      percent: 0,
    };
  }

  return null;
};

const playerEventNormalizer: ServerNormalizer = (data): PlayerEvent | null => {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;

  if (d.type !== "PLAYER_EVENT") return null;

  const inner = d.data;
  if (!inner || typeof inner !== "object") return null;
  const ev = inner as Record<string, unknown>;
  const event = ev.event;

  if (event === "ended") {
    return { type: "complete" };
  }

  if (event === "timeupdate" || event === "play") {
    const currentTime =
      typeof ev.currentTime === "number"
        ? ev.currentTime
        : typeof ev.timestamp === "number"
        ? ev.timestamp
        : null;

    if (currentTime === null) return null;

    const percent = typeof ev.progress === "number" ? ev.progress * 100 : 0;

    return {
      type: "progress",
      currentTime,
      duration: typeof ev.duration === "number" ? ev.duration : 0,
      percent,
    };
  }

  return null;
};

const combinedNormalizer: ServerNormalizer = (data): PlayerEvent | null =>
  playerEventNormalizer(data) ?? megacloudNormalizer(data);

// Matches --primary in src/styles/globals.css: oklch(75.255% 0.10336 185.706) -> #54c4b8
const SITE_ACCENT_HEX = "54c4b8";

function buildAnimeEmbedUrl(
  kind: "ani" | "mal",
  id: number | string,
  episodeNumber: number | string,
  language: "sub" | "dub"
): string {
  return `https://animeembed.com/embed/${kind}/${id}/${episodeNumber}?track=${language}&autoPlay=1&accent=${SITE_ACCENT_HEX}`;
}

function buildStrmcxUrl(
  catalog: "anilist" | "mal",
  id: number | string,
  episodeNumber: number | string,
  language: "sub" | "dub"
): string {
  return `https://strm.cx/stream/${catalog}/${id}/${episodeNumber}/${language}?color=${SITE_ACCENT_HEX}`;
}

function buildAnilistServers(params: GetServersParams): Server[] {
  const { anilistId, episodeNumber, language } = params;
  if (!anilistId) return [];

  return [
    {
      id: "vidnest.fun",
      name: "Animekun 1",
      url: `https://vidnest.fun/animepahe/${anilistId}/${episodeNumber}/${language}`,
      isStatic: true,
      category: "anilist",
      normalizer: megacloudNormalizer,
    },
    {
      id: "tryembed.us.cc",
      name: "Animekun 2",
      url: `https://tryembed.us.cc/embed/anime/${anilistId}/${episodeNumber}/${language}`,
      isStatic: true,
      category: "anilist",
      normalizer: playerEventNormalizer,
    },
    {
      id: "vidnest.fun.anime",
      name: "Animekun 3",
      url: `https://vidnest.fun/anime/${anilistId}/${episodeNumber}/${language}`,
      isStatic: true,
      category: "anilist",
      normalizer: megacloudNormalizer,
    },
    {
      id: "megaplay.buzz.ani",
      name: "Animekun 4",
      url: `https://megaplay.buzz/stream/ani/${anilistId}/${episodeNumber}/${language}`,
      isStatic: true,
      category: "anilist",
      normalizer: megacloudNormalizer,
    },
    {
      id: "animeembed.com.ani",
      name: "Animekun 5",
      url: buildAnimeEmbedUrl("ani", anilistId, episodeNumber, language),
      isStatic: true,
      category: "anilist",
      normalizer: combinedNormalizer,
    },
    {
      id: "vidy.st",
      name: "Animekun 6",
      url: `https://www.vidy.st/anime/${anilistId}/${episodeNumber}?color=${SITE_ACCENT_HEX}&nextEpisode=true`,
      isStatic: true,
      category: "anilist",
      normalizer: playerEventNormalizer,
    },
    {
      id: "strm.cx.ani",
      name: "Animekun 7",
      url: buildStrmcxUrl("anilist", anilistId, episodeNumber, language),
      isStatic: true,
      category: "anilist",
    },
  ];
}

function buildMalServers(params: GetServersParams): Server[] {
  const { malId, episodeNumber, language } = params;
  if (!malId) return [];

  return [
    {
      id: "megaplay.buzz.mal",
      name: "Animekun 1",
      url: `https://megaplay.buzz/stream/mal/${malId}/${episodeNumber}/${language}`,
      isStatic: true,
      category: "mal",
      normalizer: megacloudNormalizer,
    },
    {
      id: "animeembed.com.mal",
      name: "Animekun 2",
      url: buildAnimeEmbedUrl("mal", malId, episodeNumber, language),
      isStatic: true,
      category: "mal",
      normalizer: combinedNormalizer,
    },
    {
      id: "strm.cx.mal",
      name: "Animekun 3",
      url: buildStrmcxUrl("mal", malId, episodeNumber, language),
      isStatic: true,
      category: "mal",
    },
  ];
}

function buildTmdbServers(params: GetServersParams): Server[] {
  const { tmdbId, tmdbSeason, tmdbEpisode, episodeNumber } = params;
  if (!tmdbId) return [];

  const season = tmdbSeason ?? 1;
  const episode = tmdbEpisode ?? episodeNumber;

  return [
    {
      id: "vidfast.pro",
      name: "Animekun 1",
      url: `https://vidfast.pro/tv/${tmdbId}/${season}/${episode}`,
      isStatic: true,
      category: "tmdb",
      normalizer: playerEventNormalizer,
    },
    {
      id: "player.videasy.net",
      name: "Animekun 2",
      url: `https://player.videasy.net/tv/${tmdbId}/${season}/${episode}`,
      isStatic: true,
      category: "tmdb",
      normalizer: playerEventNormalizer,
    },
  ];
}

export function getServers(params: GetServersParams): {
  mal: Server[];
  anilist: Server[];
  tmdb: Server[];
} {
  return {
    mal: buildMalServers(params),
    anilist: buildAnilistServers(params),
    tmdb: buildTmdbServers(params),
  };
}

export async function fetchKwikUrl(
  malId: number | string,
  episodeNumber: number | string,
  language: "sub" | "dub",
  signal?: AbortSignal
): Promise<string | null> {
  const now = Date.now();
  const nextHour = Math.ceil(now / 3600000) * 3600000;
  const unixTs = Math.floor(nextHour / 1000);

  const res = await fetchWithTimeout(
    `${config.MEWCDN.URI}/${malId}/${episodeNumber}/${unixTs}`,
    { method: "GET" },
    config.MEWCDN.TIMEOUT_MS,
    signal
  );

  if (!res.ok) {
    throw new ApiError(`Server returned ${res.status}`, {
      code: res.status >= 500 ? "SERVER" : "BAD_REQUEST",
      status: res.status,
    });
  }

  const data: KwikResponse = (await res.json()) as KwikResponse;
  const qualities = [
    "Kiwi-Stream-1080p",
    "Kiwi-Stream-720p",
    "Kiwi-Stream-360p",
  ] as const;

  for (const q of qualities) {
    const entry = data[q];
    if (!entry) continue;
    const url = language === "dub" ? entry.dub?.url : entry.sub?.url;
    if (url) return `https://kwik.cx/e/${url}`;
  }

  return null;
}

export default getServers;
