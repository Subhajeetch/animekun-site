import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Calendar,
  ChevronDown,
  Clock,
  ExternalLink,
  History,
  Play,
  SlidersHorizontal,
  Trash2,
  Tv,
  X,
} from "lucide-react";
import CustomImage from "@/components/common/custom-image";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import type { WatchHistoryEntry } from "@/types/watch";
import { getAnimePoster, getAnimeTitle } from "@/utils/anime-card";
import {
  clearWatchHistory,
  getWatchHistory,
  removeHistoryAnime,
  removeHistoryEpisode,
  subscribeStorage,
} from "@/utils/watchStorage";

type DateSortOrder = "desc" | "asc";

const SORT_LABELS: Record<DateSortOrder, string> = {
  desc: "Newest First",
  asc: "Oldest First",
};

const shortDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const timeOnlyFormatter = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});

function getLocalDayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function formatDateHeading(ts: number): string {
  const now = new Date();
  const todayKey = getLocalDayKey(now.getTime());
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = getLocalDayKey(yesterday.getTime());

  const targetKey = getLocalDayKey(ts);
  const formatted = shortDateFormatter.format(new Date(ts));

  if (targetKey === todayKey) return `Today · ${formatted}`;
  if (targetKey === yesterdayKey) return `Yesterday · ${formatted}`;
  return formatted;
}

function formatEpisodeWatchedWhen(ts: number): string {
  const now = new Date();
  const todayKey = getLocalDayKey(now.getTime());
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = getLocalDayKey(yesterday.getTime());
  const targetKey = getLocalDayKey(ts);

  const date = new Date(ts);
  if (targetKey === todayKey) return `Today at ${timeOnlyFormatter.format(date)}`;
  if (targetKey === yesterdayKey) return `Yesterday at ${timeOnlyFormatter.format(date)}`;
  return dateTimeFormatter.format(date);
}

function formatPlaybackTime(secs: number): string {
  const total = Math.max(0, Math.floor(secs));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function HistoryPage() {
  useDocumentTitle("Watch History — AnimeKun");

  const [sortOrder, setSortOrder] = useState<DateSortOrder>("desc");
  const [entries, setEntries] = useState<WatchHistoryEntry[]>(() =>
    getWatchHistory("desc")
  );
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setEntries(getWatchHistory(sortOrder));
    return subscribeStorage(() => {
      setEntries(getWatchHistory(sortOrder));
    });
  }, [sortOrder]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const totalEpisodesTracked = useMemo(
    () => entries.reduce((sum, entry) => sum + entry.episodes.length, 0),
    [entries]
  );

  const groupedByDate = useMemo(() => {
    const groups: Array<{ dayKey: string; label: string; items: WatchHistoryEntry[] }> = [];
    const lookup = new Map<string, { dayKey: string; label: string; items: WatchHistoryEntry[] }>();

    for (const entry of entries) {
      const dayKey = getLocalDayKey(entry.lastWatchedAt);
      let group = lookup.get(dayKey);
      if (!group) {
        group = {
          dayKey,
          label: formatDateHeading(entry.lastWatchedAt),
          items: [],
        };
        lookup.set(dayKey, group);
        groups.push(group);
      }
      group.items.push(entry);
    }
    return groups;
  }, [entries]);

  const toggleExpand = (animeId: number) => {
    setExpandedIds((prev) => ({
      ...prev,
      [animeId]: !prev[animeId],
    }));
  };

  const handleClear = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    clearWatchHistory();
    setExpandedIds({});
    setConfirmClear(false);
  };

  return (
    <div className="min-h-screen bg-background text-foreground px-4 md:px-8 lg:px-12 py-6">
      <section className="flex flex-col border-b border-zinc-800 pb-5">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div className="min-w-0 flex items-center gap-3">
            <span className="h-8 w-1.5 shrink-0 bg-primary" aria-hidden="true" />
            <h1 className="text-xl md:text-4xl font-black tracking-tight truncate">
              Watch History
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div ref={dropdownRef} className="relative inline-block text-left text-xs md:text-sm">
              <button
                type="button"
                onClick={() => setDropdownOpen((v) => !v)}
                aria-expanded={dropdownOpen}
                aria-haspopup="listbox"
                className="inline-flex items-center gap-2 px-2.5 py-2 md:px-4 md:py-2.5 bg-primary/10 border border-primary/60 hover:border-primary hover:text-primary font-bold uppercase tracking-wider transition-colors"
              >
                <SlidersHorizontal size={16} />
                <span>Sort: {SORT_LABELS[sortOrder]}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-zinc-500 transition-transform duration-200 ${
                    dropdownOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {dropdownOpen && (
                <ul
                  role="listbox"
                  className="absolute right-0 mt-1.5 w-48 bg-muted border border-primary/30 text-foreground/70 font-medium shadow-2xl z-50 focus:outline-none"
                >
                  {(["desc", "asc"] as const).map((order) => (
                    <li
                      key={order}
                      role="option"
                      aria-selected={sortOrder === order}
                      onClick={() => {
                        setSortOrder(order);
                        setDropdownOpen(false);
                      }}
                      className={`px-4 py-2.5 hover:bg-primary/10 hover:text-primary transition-colors cursor-pointer text-xs font-semibold uppercase tracking-wide flex items-center justify-between ${
                        sortOrder === order
                          ? "bg-primary/10 text-primary border-l-2 border-primary"
                          : ""
                      }`}
                    >
                      {SORT_LABELS[order]}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {entries.length > 0 && (
              <button
                type="button"
                onClick={handleClear}
                onBlur={() => setConfirmClear(false)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 md:py-2.5 border text-xs font-bold uppercase tracking-wider transition-colors ${
                  confirmClear
                    ? "border-destructive bg-destructive/15 text-destructive"
                    : "border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:border-destructive/70 hover:text-destructive"
                }`}
              >
                <Trash2 size={14} />
                <span>{confirmClear ? "Confirm Clear" : "Clear"}</span>
              </button>
            )}
          </div>
        </div>

        <p className="text-xs md:text-sm text-zinc-400 mt-2">
          {entries.length === 0
            ? "Episodes you watch are automatically recorded locally with timestamps."
            : `${entries.length} ${entries.length === 1 ? "anime" : "anime"} · ${totalEpisodesTracked} ${
                totalEpisodesTracked === 1 ? "episode" : "episodes"
              } watched locally.`}
        </p>
      </section>

      {entries.length === 0 ? (
        <section className="mt-12 border border-zinc-800 bg-zinc-900/30 p-8 md:p-12 text-center max-w-xl mx-auto">
          <div className="w-12 h-12 mx-auto mb-4 border border-zinc-700 bg-primary/10 flex items-center justify-center">
            <History className="w-6 h-6 text-primary" />
          </div>
          <h2 className="text-lg font-black uppercase tracking-wider text-foreground">
            No Watch History Yet
          </h2>
          <p className="mt-2 text-sm text-zinc-400">
            Start watching an episode and every episode you view will appear here
            sorted by date.
          </p>
          <Link
            to="/home"
            className="mt-6 inline-flex items-center gap-2 px-6 py-2.5 bg-primary/80 hover:bg-primary text-sm font-bold uppercase tracking-wider transition-colors"
          >
            Start Watching
          </Link>
        </section>
      ) : (
        <div className="mt-8 space-y-8">
          {groupedByDate.map((group) => (
            <section key={group.dayKey} aria-label={group.label}>
              <div className="flex items-center gap-3 mb-4">
                <span className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-[0.18em] text-primary">
                  <Calendar size={14} aria-hidden="true" />
                  {group.label}
                </span>
                <div className="flex-1 h-px bg-zinc-800" />
              </div>

              <div className="space-y-3">
                {group.items.map((entry) => {
                  const isOpen = Boolean(expandedIds[entry.anime.id]);
                  const title = getAnimeTitle(entry.anime);
                  const cover = getAnimePoster(entry.anime);
                  const accentColor = entry.anime.coverImage.color ?? "#3f3f46";
                  const orderedEpisodes =
                    sortOrder === "asc"
                      ? [...entry.episodes].sort((a, b) => a.watchedAt - b.watchedAt)
                      : entry.episodes;

                  return (
                    <article
                      key={entry.anime.id}
                      className={`border transition-colors duration-200 ${
                        isOpen
                          ? "border-primary/60 bg-zinc-900/50"
                          : "border-zinc-800 bg-zinc-900/30 hover:border-zinc-700"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 md:p-4">
                        <button
                          type="button"
                          onClick={() => toggleExpand(entry.anime.id)}
                          aria-expanded={isOpen}
                          aria-controls={`history-panel-${entry.anime.id}`}
                          className="flex flex-1 min-w-0 items-center gap-3.5 text-left group"
                        >
                          <div
                            className="w-14 h-20 md:w-16 md:h-24 shrink-0 overflow-hidden border bg-zinc-950"
                            style={{ borderColor: accentColor }}
                          >
                            {cover ? (
                              <CustomImage
                                src={cover}
                                alt={title}
                                width={64}
                                height={96}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[10px] uppercase text-zinc-600">
                                No img
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="text-base md:text-lg font-black text-foreground group-hover:text-primary transition-colors truncate">
                                {title}
                              </h2>
                              <span className="inline-flex items-center gap-1 border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary shrink-0">
                                <Tv size={11} aria-hidden="true" />
                                {entry.episodes.length}{" "}
                                {entry.episodes.length === 1 ? "Ep" : "Eps"} Watched
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-400">
                              {entry.anime.format && (
                                <span className="uppercase font-semibold text-zinc-300">
                                  {entry.anime.format.replace(/_/g, " ")}
                                </span>
                              )}
                              {entry.anime.seasonYear && (
                                <>
                                  <span className="text-zinc-700">•</span>
                                  <span>{entry.anime.seasonYear}</span>
                                </>
                              )}
                              <span className="text-zinc-700">•</span>
                              <span>Last Ep {entry.lastEpisode}</span>
                            </div>

                            <p className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500">
                              <Clock size={12} className="text-primary/70 shrink-0" />
                              <span>{formatEpisodeWatchedWhen(entry.lastWatchedAt)}</span>
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                          <Link
                            to={`/watch/${entry.anime.slug}?episode=${entry.lastEpisode}`}
                            className="inline-flex items-center gap-1.5 px-3 py-2 bg-primary/80 hover:bg-primary text-xs font-bold uppercase tracking-wider transition-colors"
                          >
                            <Play size={12} className="fill-current" />
                            <span>Continue Ep {entry.lastEpisode}</span>
                          </Link>

                          <Link
                            to={`/anime/${entry.anime.slug}`}
                            aria-label={`View details for ${title}`}
                            title="Anime info"
                            className="inline-flex items-center justify-center h-8 w-8 border border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-primary hover:text-primary transition-colors"
                          >
                            <ExternalLink size={14} />
                          </Link>

                          <button
                            type="button"
                            onClick={() => removeHistoryAnime(entry.anime.id)}
                            aria-label={`Remove ${title} from history`}
                            title="Remove anime from history"
                            className="inline-flex items-center justify-center h-8 w-8 border border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-destructive hover:text-destructive transition-colors"
                          >
                            <Trash2 size={14} />
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleExpand(entry.anime.id)}
                            aria-expanded={isOpen}
                            aria-controls={`history-panel-${entry.anime.id}`}
                            aria-label={isOpen ? `Collapse ${title}` : `Expand ${title}`}
                            className="inline-flex items-center justify-center h-8 w-8 border border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-primary hover:text-primary transition-colors"
                          >
                            <ChevronDown
                              size={16}
                              className={`transition-transform duration-300 ease-out ${
                                isOpen ? "rotate-180 text-primary" : ""
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      <div
                        id={`history-panel-${entry.anime.id}`}
                        aria-hidden={!isOpen}
                        inert={!isOpen ? true : undefined}
                        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                          isOpen
                            ? "grid-rows-[1fr] opacity-100"
                            : "grid-rows-[0fr] opacity-0"
                        }`}
                      >
                        <div className="overflow-hidden">
                          <div className="border-t border-zinc-800/80 bg-zinc-950/50 px-3 py-3 md:px-4">
                            <p className="text-[10px] uppercase tracking-[0.2em] font-bold text-zinc-500 mb-2.5">
                              Watched Episodes ({orderedEpisodes.length})
                            </p>

                            <div className="divide-y divide-zinc-800/60 border border-zinc-800/80 bg-zinc-900/30">
                              {orderedEpisodes.map((ep) => {
                                const epTitle =
                                  ep.episodeTitle && ep.episodeTitle.trim()
                                    ? ep.episodeTitle
                                    : `Episode ${ep.episode}`;
                                const hasProgress =
                                  typeof ep.percent === "number" && ep.percent > 0;

                                return (
                                  <div
                                    key={`${entry.anime.id}-ep-${ep.episode}`}
                                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3 py-2.5 hover:bg-zinc-800/30 transition-colors"
                                  >
                                    <div className="min-w-0 flex-1 space-y-1">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[11px] font-black tabular-nums text-primary shrink-0">
                                          EP {ep.episode}
                                        </span>
                                        <span className="text-sm font-bold text-zinc-200 truncate">
                                          {epTitle}
                                        </span>
                                        <span className="border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                                          {ep.language}
                                        </span>
                                        {ep.serverName && (
                                          <span className="text-[10px] uppercase tracking-wider text-zinc-500">
                                            {ep.serverName}
                                          </span>
                                        )}
                                      </div>

                                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-500">
                                        <span className="inline-flex items-center gap-1">
                                          <Clock size={11} className="text-zinc-500" />
                                          {formatEpisodeWatchedWhen(ep.watchedAt)}
                                        </span>
                                        {hasProgress &&
                                          typeof ep.progressSeconds === "number" && (
                                            <span className="tabular-nums text-primary/80">
                                              {formatPlaybackTime(ep.progressSeconds)}
                                              {typeof ep.durationSeconds === "number" &&
                                              ep.durationSeconds > 0
                                                ? ` / ${formatPlaybackTime(ep.durationSeconds)}`
                                                : ""}{" "}
                                              ({Math.round(ep.percent ?? 0)}%)
                                            </span>
                                          )}
                                      </div>

                                      {hasProgress && (
                                        <div className="w-full max-w-xs h-0.5 bg-zinc-800 overflow-hidden mt-1">
                                          <div
                                            className="h-full bg-primary"
                                            style={{
                                              width: `${Math.min(
                                                Math.max(ep.percent ?? 0, 0),
                                                100
                                              )}%`,
                                            }}
                                          />
                                        </div>
                                      )}
                                    </div>

                                    <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                                      <Link
                                        to={`/watch/${entry.anime.slug}?episode=${ep.episode}`}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-zinc-700 bg-zinc-900 text-[11px] font-bold uppercase tracking-wider text-zinc-200 hover:border-primary hover:text-primary transition-colors"
                                      >
                                        <Play size={11} className="fill-current" />
                                        Watch
                                      </Link>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          removeHistoryEpisode(entry.anime.id, ep.episode)
                                        }
                                        aria-label={`Remove Episode ${ep.episode} of ${title} from history`}
                                        title={`Remove Episode ${ep.episode}`}
                                        className="inline-flex items-center justify-center h-7 w-7 border border-zinc-800 text-zinc-500 hover:border-destructive hover:text-destructive transition-colors"
                                      >
                                        <X size={13} />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
