import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  BookText,
  ChevronDown,
  FolderHeart,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import AnimeCard from "@/components/common/AnimeCard";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import type { AnimeType } from "@/types/anime-card";
import type { CustomWatchList, WatchListEntry, WatchListStatus } from "@/types/watch";
import { getAnimeTitle } from "@/utils/anime-card";
import {
  clearWatchList,
  createCustomList,
  DEFAULT_WATCH_LISTS,
  deleteCustomList,
  getCustomLists,
  getStatusLabel,
  getWatchList,
  removeFromWatchList,
  setAnimeWatchStatus,
  subscribeStorage,
  toggleAnimeInCustomList,
} from "@/utils/watchStorage";

type SortMode = "recent" | "title";
type FilterListId = "all" | WatchListStatus | string;

const SORT_LABELS: Record<SortMode, string> = {
  recent: "Recently Added",
  title: "A-Z",
};

const STATUS_BADGE_STYLES: Record<WatchListStatus, string> = {
  watching: "border-emerald-500/50 bg-emerald-950/90 text-emerald-300",
  plan_to_watch: "border-sky-500/50 bg-sky-950/90 text-sky-300",
  completed: "border-primary/60 bg-background/90 text-primary",
  on_hold: "border-amber-500/50 bg-amber-950/90 text-amber-300",
  dropped: "border-rose-500/50 bg-rose-950/90 text-rose-300",
};

export default function WatchListPage() {
  useDocumentTitle("Watch List — AnimeKun");

  const [sortBy, setSortBy] = useState<SortMode>("recent");
  const [activeFilter, setActiveFilter] = useState<FilterListId>("all");
  const [allEntries, setAllEntries] = useState<WatchListEntry[]>(() =>
    getWatchList("recent")
  );
  const [customLists, setCustomLists] = useState<CustomWatchList[]>(() =>
    getCustomLists()
  );

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [creatingList, setCreatingList] = useState(false);
  const [newListName, setNewListName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const newListInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const sync = () => {
      setAllEntries(getWatchList(sortBy));
      setCustomLists(getCustomLists());
    };
    sync();
    return subscribeStorage(sync);
  }, [sortBy]);

  useEffect(() => {
    if (
      activeFilter !== "all" &&
      !DEFAULT_WATCH_LISTS.some((d) => d.id === activeFilter) &&
      !customLists.some((c) => c.id === activeFilter)
    ) {
      setActiveFilter("all");
    }
  }, [activeFilter, customLists]);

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

  useEffect(() => {
    if (creatingList) {
      const id = setTimeout(() => newListInputRef.current?.focus(), 20);
      return () => clearTimeout(id);
    }
  }, [creatingList]);

  const counts = useMemo(() => {
    const statusCounts: Record<WatchListStatus, number> = {
      watching: 0,
      plan_to_watch: 0,
      completed: 0,
      on_hold: 0,
      dropped: 0,
    };
    const customCounts: Record<string, number> = {};

    for (const entry of allEntries) {
      if (entry.status) {
        statusCounts[entry.status] += 1;
      }
      for (const cid of entry.customListIds) {
        customCounts[cid] = (customCounts[cid] ?? 0) + 1;
      }
    }

    return { total: allEntries.length, statusCounts, customCounts };
  }, [allEntries]);

  const visibleEntries = useMemo(() => {
    if (activeFilter === "all") return allEntries;
    if (DEFAULT_WATCH_LISTS.some((d) => d.id === activeFilter)) {
      return allEntries.filter((entry) => entry.status === activeFilter);
    }
    return allEntries.filter((entry) =>
      entry.customListIds.includes(activeFilter)
    );
  }, [allEntries, activeFilter]);

  const customListNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const list of customLists) {
      map.set(list.id, list.name);
    }
    return map;
  }, [customLists]);

  const activeListDisplayName = useMemo(() => {
    if (activeFilter === "all") return "All Saved";
    const def = DEFAULT_WATCH_LISTS.find((d) => d.id === activeFilter);
    if (def) return def.label;
    return customListNameMap.get(activeFilter) ?? "Watch List";
  }, [activeFilter, customListNameMap]);

  const handleRemove = (e: React.MouseEvent, entry: WatchListEntry) => {
    e.preventDefault();
    e.stopPropagation();

    if (activeFilter === "all") {
      removeFromWatchList(entry.anime.id);
      return;
    }

    if (DEFAULT_WATCH_LISTS.some((d) => d.id === activeFilter)) {
      setAnimeWatchStatus(entry.anime, null);
      return;
    }

    toggleAnimeInCustomList(entry.anime, activeFilter);
  };

  const handleClear = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    clearWatchList(activeFilter);
    setConfirmClear(false);
  };

  const handleCreateCustomList = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createCustomList(newListName);
    if (!res.ok) {
      if (res.reason === "empty") setCreateError("Enter a list name.");
      else if (res.reason === "duplicate") setCreateError("That list already exists.");
      else setCreateError("Maximum custom list limit reached.");
      return;
    }

    setNewListName("");
    setCreateError(null);
    setCreatingList(false);
    setActiveFilter(res.list.id);
  };

  const handleDeleteCustomList = (e: React.MouseEvent, listId: string) => {
    e.preventDefault();
    e.stopPropagation();
    deleteCustomList(listId);
    if (activeFilter === listId) {
      setActiveFilter("all");
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground px-4 md:px-8 lg:px-12 py-6">
      <section className="flex flex-col border-b border-zinc-800 pb-5">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div className="min-w-0 flex items-center gap-3">
            <span className="h-8 w-1.5 shrink-0 bg-primary" aria-hidden="true" />
            <h1 className="text-xl md:text-4xl font-black tracking-tight truncate">
              Watch List
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setCreatingList((v) => !v);
                setCreateError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 md:py-2.5 border text-xs font-bold uppercase tracking-wider transition-colors ${
                creatingList
                  ? "border-primary bg-primary/15 text-primary"
                  : "border-zinc-700 bg-zinc-900/50 text-zinc-200 hover:border-primary hover:text-primary"
              }`}
            >
              <Plus size={14} />
              <span>New List</span>
            </button>

            <div ref={dropdownRef} className="relative inline-block text-left text-xs md:text-sm">
              <button
                type="button"
                onClick={() => setDropdownOpen((v) => !v)}
                aria-expanded={dropdownOpen}
                aria-haspopup="listbox"
                className="inline-flex items-center gap-2 px-2.5 py-2 md:px-4 md:py-2.5 bg-primary/10 border border-primary/60 hover:border-primary hover:text-primary font-bold uppercase tracking-wider transition-colors"
              >
                <SlidersHorizontal size={16} />
                <span>Sort: {SORT_LABELS[sortBy]}</span>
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
                  {(["recent", "title"] as const).map((mode) => (
                    <li
                      key={mode}
                      role="option"
                      aria-selected={sortBy === mode}
                      onClick={() => {
                        setSortBy(mode);
                        setDropdownOpen(false);
                      }}
                      className={`px-4 py-2.5 hover:bg-primary/10 hover:text-primary transition-colors cursor-pointer text-xs font-semibold uppercase tracking-wide flex items-center justify-between ${
                        sortBy === mode
                          ? "bg-primary/10 text-primary border-l-2 border-primary"
                          : ""
                      }`}
                    >
                      {SORT_LABELS[mode]}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {visibleEntries.length > 0 && (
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
          {counts.total === 0
            ? "Organize shows into Watching, Want to Watch, Watched, or your own custom lists."
            : `${counts.total} ${counts.total === 1 ? "anime" : "anime titles"} saved locally across ${
                DEFAULT_WATCH_LISTS.length + customLists.length
              } lists.`}
        </p>

        {creatingList && (
          <form
            onSubmit={handleCreateCustomList}
            className="mt-4 flex flex-wrap items-center gap-2 border border-zinc-800 bg-zinc-900/40 p-3 max-w-md"
          >
            <input
              ref={newListInputRef}
              type="text"
              value={newListName}
              onChange={(e) => {
                setNewListName(e.target.value);
                if (createError) setCreateError(null);
              }}
              maxLength={36}
              placeholder="Custom list name (e.g. Weekend Binge)"
              aria-label="Custom list name"
              className="flex-1 min-w-44 h-9 px-3 bg-zinc-950 border border-zinc-700 focus:border-primary text-xs text-foreground placeholder:text-zinc-600 outline-none"
            />
            <button
              type="submit"
              className="px-4 h-9 bg-primary/85 hover:bg-primary text-primary-foreground text-xs font-bold uppercase tracking-wider transition-colors"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => {
                setCreatingList(false);
                setNewListName("");
                setCreateError(null);
              }}
              className="px-3 h-9 border border-zinc-800 text-xs font-bold uppercase tracking-wider text-zinc-400 hover:text-foreground transition-colors"
            >
              Cancel
            </button>
            {createError && (
              <p className="w-full text-xs text-destructive">{createError}</p>
            )}
          </form>
        )}

        {/* List Filter Bar */}
        <div
          className="mt-5 flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label="Filter by watch list"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeFilter === "all"}
            onClick={() => setActiveFilter("all")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 border text-xs font-bold uppercase tracking-wider transition-colors ${
              activeFilter === "all"
                ? "border-primary bg-primary/15 text-primary"
                : "border-zinc-800 bg-zinc-900/40 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
            }`}
          >
            <span>All</span>
            <span className="text-[11px] opacity-70 tabular-nums">{counts.total}</span>
          </button>

          {DEFAULT_WATCH_LISTS.map((option) => {
            const isActive = activeFilter === option.id;
            const count = counts.statusCounts[option.id];
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveFilter(option.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 border text-xs font-bold uppercase tracking-wider transition-colors ${
                  isActive
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-zinc-800 bg-zinc-900/40 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
                }`}
              >
                <span>{option.label}</span>
                <span className="text-[11px] opacity-70 tabular-nums">{count}</span>
              </button>
            );
          })}

          {customLists.map((list) => {
            const isActive = activeFilter === list.id;
            const count = counts.customCounts[list.id] ?? 0;
            return (
              <div
                key={list.id}
                className={`inline-flex items-center border transition-colors ${
                  isActive
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-zinc-800 bg-zinc-900/40 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveFilter(list.id)}
                  className="inline-flex items-center gap-2 pl-3 pr-2 py-2 text-xs font-bold uppercase tracking-wider"
                >
                  <FolderHeart size={13} className="shrink-0" />
                  <span>{list.name}</span>
                  <span className="text-[11px] opacity-70 tabular-nums">{count}</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => handleDeleteCustomList(e, list.id)}
                  aria-label={`Delete custom list ${list.name}`}
                  title={`Delete ${list.name}`}
                  className="pr-2.5 pl-1 py-2 text-zinc-500 hover:text-destructive transition-colors"
                >
                  <X size={12} />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {visibleEntries.length === 0 ? (
        <section className="mt-12 border border-zinc-800 bg-zinc-900/30 p-8 md:p-12 text-center max-w-xl mx-auto">
          <div className="w-12 h-12 mx-auto mb-4 border border-zinc-700 bg-primary/10 flex items-center justify-center">
            <BookText className="w-6 h-6 text-primary" />
          </div>
          <h2 className="text-lg font-black uppercase tracking-wider text-foreground">
            {activeFilter === "all"
              ? "Your Watch List is Empty"
              : `No Anime in ${activeListDisplayName}`}
          </h2>
          <p className="mt-2 text-sm text-zinc-400">
            Use the <span className="text-primary font-bold">+ Add to List</span> dropdown on
            any anime or watch page to assign shows to{" "}
            {activeFilter === "all" ? "your lists" : activeListDisplayName}.
          </p>
          <Link
            to="/home"
            className="mt-6 inline-flex items-center gap-2 px-6 py-2.5 bg-primary/80 hover:bg-primary text-sm font-bold uppercase tracking-wider transition-colors"
          >
            Browse Anime
          </Link>
        </section>
      ) : (
        <section
          className="mt-8 grid anime-grid gap-4"
          aria-label={`Anime in ${activeListDisplayName}`}
        >
          {visibleEntries.map((entry, index) => {
            const title = getAnimeTitle(entry.anime);
            return (
              <article
                key={entry.anime.id}
                className="relative flex flex-col opacity-0 animate-fade-in-up"
                style={{
                  animationDelay: `${index * 30}ms`,
                  animationFillMode: "forwards",
                }}
              >
                <div className="relative flex-1">
                  <AnimeCard anime={entry.anime as unknown as AnimeType} />

                  {entry.status && (
                    <span
                      className={`absolute top-2 left-2 z-10 px-2 py-0.5 border text-[10px] font-black uppercase tracking-wider backdrop-blur pointer-events-none ${STATUS_BADGE_STYLES[entry.status]}`}
                    >
                      {getStatusLabel(entry.status)}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={(e) => handleRemove(e, entry)}
                    aria-label={
                      activeFilter === "all"
                        ? `Remove ${title} from watch list`
                        : `Remove ${title} from ${activeListDisplayName}`
                    }
                    title={
                      activeFilter === "all"
                        ? `Remove ${title}`
                        : `Remove from ${activeListDisplayName}`
                    }
                    className="absolute top-2 right-2 z-10 h-7 w-7 flex items-center justify-center border border-zinc-700 bg-background/85 text-zinc-300 backdrop-blur transition-colors hover:border-destructive hover:text-destructive"
                  >
                    <X size={14} />
                  </button>
                </div>

                {entry.customListIds.length > 0 && (
                  <div className="flex flex-wrap gap-1 px-2 py-1.5 border-x border-b border-zinc-800 bg-zinc-950/60">
                    {entry.customListIds.map((cid) => {
                      const listName = customListNameMap.get(cid);
                      if (!listName) return null;
                      return (
                        <span
                          key={cid}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-zinc-800 bg-zinc-900 text-[10px] font-bold text-zinc-400 truncate max-w-full"
                        >
                          <FolderHeart size={10} className="text-primary shrink-0" />
                          <span className="truncate">{listName}</span>
                        </span>
                      );
                    })}
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
