import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import AnimeSequence from "@/components/common/AnimeSequence";
import CustomImage from "@/components/common/custom-image";
import WatchListButton from "@/components/common/WatchListButton";
import AnimeCast from "@/pages/anime/components/AnimeCast";
import AnimeExternalLinks from "@/pages/anime/components/AnimeExternalLinks";
import AnimeLoading from "@/pages/anime/components/AnimeLoading";
import AnimeErrorState from "@/pages/anime/components/AnimeErrorState";
import NotFoundPage from "@/pages/NotFoundPage";
import {
  extractIdFromSlug,
  formatFuzzyDate,
  getAnime,
} from "@/services/anilist/anime.service";
import {
  type AnimeDetails,
  MediaFormat,
  MediaStatus,
  type RelatedAnime,
  RelationType,
} from "@/types/anilist";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { ApiError, isAbortError, notifyApiError } from "@/utils/errors";
import { toAnimeSnapshot } from "@/utils/watchStorage";

function formatStatus(status: MediaStatus | null): string {
  const map: Record<MediaStatus, string> = {
    FINISHED: "Finished Airing",
    RELEASING: "Currently Airing",
    NOT_YET_RELEASED: "Not Yet Aired",
    CANCELLED: "Cancelled",
    HIATUS: "On Hiatus",
  };
  return status ? (map[status] ?? status) : "Unknown";
}

function formatFormat(format: MediaFormat | null): string {
  const map: Record<MediaFormat, string> = {
    TV: "TV",
    TV_SHORT: "TV Short",
    MOVIE: "Movie",
    SPECIAL: "Special",
    OVA: "OVA",
    ONA: "ONA",
    MUSIC: "Music",
  };
  return format ? (map[format] ?? format) : "Unknown";
}

function formatSeason(season: string | null, year: number | null): string | null {
  if (!season) return null;
  const s = season.charAt(0) + season.slice(1).toLowerCase();
  return year ? `${s} ${year}` : s;
}

function cleanDescription(html: string | null): string {
  if (!html) return "";
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&[a-z]+;/gi, " ")
    .trim();
}

function getStatusColor(status: MediaStatus | null): string {
  switch (status) {
    case MediaStatus.RELEASING:
      return "bg-emerald-500/20 text-emerald-400 border-emerald-500/40";
    case MediaStatus.FINISHED:
      return "bg-sky-500/20 text-sky-400 border-sky-500/40";
    case MediaStatus.NOT_YET_RELEASED:
      return "bg-amber-500/20 text-amber-400 border-amber-500/40";
    case MediaStatus.CANCELLED:
      return "bg-red-500/20 text-red-400 border-red-500/40";
    case MediaStatus.HIATUS:
      return "bg-orange-500/20 text-orange-400 border-orange-500/40";
    default:
      return "bg-zinc-500/20 text-zinc-400 border-zinc-500/40";
  }
}

function ScoreRing({ score, label, sub }: { score: number; label: string; sub: string }) {
  const pct = score / 100;
  const r = 28;
  const circ = 2 * Math.PI * r;
  const dash = circ * pct;
  const gap = circ - dash;
  const color = score >= 80 ? "#22d3ee" : score >= 60 ? "#a78bfa" : "#f87171";

  return (
    <div className="flex items-center gap-4">
      <div className="relative w-18 h-18 shrink-0">
        <svg viewBox="0 0 72 72" className="w-full h-full -rotate-90" aria-hidden="true">
          <circle cx="36" cy="36" r={r} fill="none" stroke="#27272a" strokeWidth="6" />
          <circle
            cx="36"
            cy="36"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="6"
            strokeLinecap="square"
            strokeDasharray={`${dash} ${gap}`}
          />
        </svg>
        <span
          className="absolute inset-0 flex items-center justify-center text-sm font-black tabular-nums"
          style={{ color }}
        >
          {score}
        </span>
      </div>
      <div>
        <p className="text-xs uppercase tracking-[0.15em] text-primary/50 font-medium">{sub}</p>
        <p className="text-sm font-bold text-foreground mt-0.5">{label}</p>
      </div>
    </div>
  );
}

function StatBox({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="border border-border bg-muted/30 px-4 py-3 flex flex-col gap-0.5 max-h-20">
      <span className="text-[10px] uppercase tracking-[0.18em] text-foreground/50 font-medium">
        {label}
      </span>
      <span className="text-sm font-bold text-foreground">{value}</span>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex gap-3 py-2.5 border-b border-border last:border-0">
      <span className="text-xs uppercase tracking-[0.15em] text-foreground/50 font-medium shrink-0 w-28">
        {label}
      </span>
      <span className="text-sm text-foreground/90 leading-relaxed">{value}</span>
    </div>
  );
}

function Chip({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 md:px-2.5 md:py-1 text-[11px] font-semibold uppercase tracking-wide border ${className}`}
    >
      {children}
    </span>
  );
}

function SectionHeader({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <h2 className="text-[11px] uppercase tracking-[0.22em] font-bold text-zinc-500">
        {children}
      </h2>
      <div className="flex-1 h-px bg-zinc-800" />
    </div>
  );
}

export default function AnimeDetailPage() {
  const { animeId = "" } = useParams<{ animeId: string }>();
  const id = extractIdFromSlug(animeId);

  const [anime, setAnime] = useState<AnimeDetails | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [notFound, setNotFound] = useState(!id);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const pageTitle = anime
    ? `${anime.title.english ?? anime.title.romaji ?? "Unknown Anime"} — AnimeApp`
    : notFound
    ? "Anime Not Found"
    : "AnimeKun";

  useDocumentTitle(pageTitle);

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
        setErrorMsg(friendly || "Something went wrong while fetching this anime's data.");
        setLoading(false);
      });

    return () => controller.abort();
  }, [id, retryCount]);

  if (loading) {
    return <AnimeLoading />;
  }

  if (notFound) {
    return <NotFoundPage />;
  }

  if (errorMsg || !anime) {
    return <AnimeErrorState message={errorMsg ?? undefined} onRetry={handleRetry} />;
  }

  const displayTitle =
    anime.title.english ?? anime.title.romaji ?? anime.title.native ?? "Unknown Anime";

  const aired = (() => {
    const start = formatFuzzyDate(anime.startDate);
    const end = formatFuzzyDate(anime.endDate);
    if (start && end) return `${start} – ${end}`;
    if (start) return `${start} – Present`;
    return "Unknown";
  })();

  const sequenceTypes = new Set<RelationType>([
    RelationType.PREQUEL,
    RelationType.SEQUEL,
    RelationType.PARENT,
    RelationType.SIDE_STORY,
    RelationType.ALTERNATIVE,
    RelationType.SPIN_OFF,
    RelationType.CONTAINS,
  ]);

  const sequenceRelations: RelatedAnime[] = anime.relations
    .filter((r) => sequenceTypes.has(r.relationType))
    .sort((a, b) => {
      const ay = a.seasonYear ?? 9999;
      const by = b.seasonYear ?? 9999;
      return ay - by;
    });

  const description = cleanDescription(anime.description);
  const studioNames = anime.studios.map((s) => s.name).join(", ") || "—";
  const producerNames = anime.producers.map((p) => p.name).join(", ") || "—";
  const season = formatSeason(anime.season, anime.seasonYear);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="relative">
        <div className="relative w-full h-36 md:h-80 lg:h-96 overflow-hidden">
          {anime.bannerImage ? (
            <>
              <CustomImage
                src={anime.bannerImage}
                width={780}
                height={320}
                alt={`${anime.title.english ?? anime.title.romaji ?? "Anime Banner"} banner`}
                className="absolute inset-0 w-full h-full object-cover object-top"
                aria-hidden="true"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    "linear-gradient(to bottom, rgba(14,14,17,0) 30%, rgba(14,14,17,0.8) 75%, rgba(14,14,17,1) 100%)",
                }}
              />
              <div
                className="absolute inset-0 opacity-[0.04] pointer-events-none"
                style={{
                  backgroundImage:
                    "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(255,255,255,0.5) 2px, rgba(255,255,255,0.5) 3px)",
                }}
              />
            </>
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-zinc-900 to-zinc-950" />
          )}
        </div>

        <div className="absolute flex gap-2 md:gap-6 top-10 md:top-21 lg:top-25 left-2 md:left-8 lg:left-12">
          <div className="shrink-0">
            <div
              className="w-26 md:w-48 lg:w-56 aspect-2/3 overflow-hidden border-2 shadow-2xl"
              style={{
                borderColor: anime.coverImage.color ?? "#3f3f46",
                boxShadow: `0 0 40px ${anime.coverImage.color ?? "#3f3f46"}44`,
              }}
            >
              <CustomImage
                src={
                  anime.coverImage.extraLarge ??
                  anime.coverImage.large ??
                  anime.coverImage.medium ??
                  ""
                }
                width={180}
                height={284}
                alt={displayTitle}
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="flex-1 min-w-0 mt-19 md:mt-50 lg:mt-61.5">
            <div className="flex flex-wrap gap-1 md:gap-2 mb-5">
              <Chip className="border-zinc-700 text-zinc-400 bg-zinc-800/60">
                {formatFormat(anime.format)}
              </Chip>
              {anime.isAdult && (
                <Chip className="border-red-700 text-red-400 bg-red-900/20">18+</Chip>
              )}
              <Chip className={getStatusColor(anime.status)}>
                {formatStatus(anime.status)}
              </Chip>
              {anime.countryOfOrigin && (
                <Chip className="border-zinc-700 text-zinc-400 bg-zinc-800/60">
                  {anime.countryOfOrigin}
                </Chip>
              )}
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                to={`/watch/${animeId}`}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-primary/80 hover:bg-primary text-sm font-bold uppercase tracking-wider transition-colors"
              >
                <svg viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                  <path d="M6.3 2.841A1.5 1.5 0 004 4.11V15.89a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                </svg>
                Watch Now
              </Link>
              <WatchListButton anime={toAnimeSnapshot(anime, animeId)} variant="detail" />
              {anime.trailer?.site === "youtube" && anime.trailer.id && (
                <a
                  href={`https://www.youtube.com/watch?v=${anime.trailer.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="items-center gap-2 px-6 py-2.5 border border-zinc-700 hover:border-zinc-500 text-zinc-300 hover:text-white text-sm font-bold uppercase tracking-wider transition-colors bg-zinc-900/60 hidden md:inline-flex"
                >
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} className="w-4 h-4">
                    <path strokeLinecap="square" d="M5 3l10 7-10 7V3z" />
                  </svg>
                  Trailer
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="px-2 md:px-8 lg:px-12 mt-20">
        <div>
          <h1 className="text-[24px] md:text-4xl lg:text-5xl font-black leading-tight tracking-tight my-1">
            {displayTitle}
          </h1>

          {anime.title.romaji && anime.title.romaji !== displayTitle && (
            <p className="text-sm text-zinc-500 mb-4 font-medium">{anime.title.romaji}</p>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {anime.genres.map((g) => (
            <span
              key={g}
              className="text-[11px] px-1.5 md:px-2.5 md:py-1 bg-background/70 border border-zinc-700 text-zinc-400 uppercase tracking-wider font-semibold"
            >
              {g}
            </span>
          ))}
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6 xl:gap-6">
          <div className="min-w-0 space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {description && (
                <section>
                  <SectionHeader>Synopsis</SectionHeader>
                  <div className="h-53.75 pr-1 overflow-y-auto">
                    <p className="text-sm text-zinc-400 leading-[1.85] whitespace-pre-line">
                      {description}
                    </p>
                  </div>
                </section>
              )}

              <section>
                <SectionHeader>Ratings</SectionHeader>
                <div className="border border-zinc-800 bg-zinc-900/40 px-5 py-5 space-y-5">
                  {anime.averageScore != null && (
                    <ScoreRing
                      score={anime.averageScore}
                      label="AniList Score"
                      sub="Community"
                    />
                  )}
                  {anime.meanScore != null && anime.meanScore !== anime.averageScore && (
                    <ScoreRing
                      score={anime.meanScore}
                      label="Mean Score"
                      sub="Average"
                    />
                  )}
                  {anime.popularity != null && (
                    <div className="flex items-center gap-4 pt-2 border-t border-zinc-800">
                      <div className="w-[72px] h-[72px] shrink-0 flex items-center justify-center border border-zinc-700 bg-zinc-800/60">
                        <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 text-amber-400">
                          <path d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
                        </svg>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.15em] text-zinc-500 font-medium">
                          Popularity
                        </p>
                        <p className="text-sm font-bold text-white mt-0.5">
                          {anime.popularity.toLocaleString()} users
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 ">
              <section className="order-2 md:order-1">
                <SectionHeader>Details</SectionHeader>
                <div className="border border-zinc-800 bg-zinc-900/40 px-4">
                  <DetailRow label="Aired" value={aired} />
                  {season && <DetailRow label="Premiered" value={season} />}
                  <DetailRow label="Studios" value={studioNames} />
                  {producerNames !== "—" && (
                    <DetailRow label="Producers" value={producerNames} />
                  )}
                  {anime.source && (
                    <DetailRow label="Source" value={anime.source.replace(/_/g, " ")} />
                  )}
                  {anime.title.native && (
                    <DetailRow label="Japanese" value={anime.title.native} />
                  )}
                  {anime.synonyms.length > 0 && (
                    <DetailRow label="Synonyms" value={anime.synonyms.join(", ")} />
                  )}
                </div>
              </section>

              <div className="order-1 md:order-2 flex flex-col gap-6">
                <div>
                  <SectionHeader>Stats</SectionHeader>
                  <div className="grid grid-cols-2 gap-1">
                    {anime.episodes && <StatBox label="Episodes" value={anime.episodes} />}
                    {anime.duration && (
                      <StatBox label="Duration" value={`${anime.duration} min`} />
                    )}
                    {anime.favourites != null && (
                      <StatBox label="Favourites" value={anime.favourites.toLocaleString()} />
                    )}
                    {anime.trending != null && (
                      <StatBox label="Trending" value={`#${anime.trending}`} />
                    )}
                  </div>
                </div>

                {anime.tags.filter((t) => !t.isGeneralSpoiler).length > 0 && (
                  <section>
                    <SectionHeader>Tags</SectionHeader>
                    <div className="flex flex-wrap gap-2">
                      {anime.tags
                        .filter((t) => !t.isGeneralSpoiler)
                        .slice(0, 20)
                        .map((tag) => (
                          <span
                            key={tag.name}
                            title={tag.description ?? undefined}
                            className="text-[11px] px-2.5 py-1 bg-zinc-900 border border-zinc-800 text-zinc-500 uppercase tracking-wider font-medium hover:border-zinc-600 hover:text-zinc-300 transition-colors cursor-default"
                          >
                            {tag.name}
                            <span className="ml-1.5 text-zinc-700">{tag.rank}%</span>
                          </span>
                        ))}
                    </div>
                  </section>
                )}
              </div>
            </div>
          </div>

          {sequenceRelations.length > 0 && (
            <aside>
              <SectionHeader>Sequence</SectionHeader>
              <AnimeSequence relations={sequenceRelations} currentId={anime.id} />
            </aside>
          )}
        </div>

        <div className="mt-6 flex flex-col gap-6">
          {anime.characters.length > 0 && (
            <section>
              <SectionHeader>Cast &amp; Characters</SectionHeader>
              <AnimeCast characters={anime.characters} />
            </section>
          )}

          {anime.externalLinks.length > 0 && (
            <section>
              <SectionHeader>Where to Watch &amp; More</SectionHeader>
              <AnimeExternalLinks links={anime.externalLinks} />
            </section>
          )}
        </div>

        <div className="h-16" />
      </div>
    </div>
  );
}
