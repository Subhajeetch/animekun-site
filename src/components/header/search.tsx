import { useState, useEffect, useRef, useCallback } from "react";
import { Link } from "react-router-dom";
import { Search, X, Film, Tv, Loader2, Clock, TrendingUp } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogClose } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { MediaFormat, type AnimeResult } from "@/types/anilist";
import CustomImage from "@/components/common/custom-image";
import getAnimeId from "@/utils/getAnimeUrl";
import { searchAnimes } from "@/services/anilist/search.service";
import { isAbortError, notifyApiError } from "@/utils/errors";
import {
  addRecentSearch,
  clearRecentSearches,
  getRecentSearches,
  getTrendingSearches,
  subscribeSearchStorage,
} from "@/utils/searchStorage";

interface SearchResult {
  id: number;
  title: string;
  type: "anime" | "movie";
  genre: string[];
  year: number;
  rating: number;
  image: string;
  description: string;
}

interface SearchRequestState {
  text: string;
  immediate: boolean;
  nonce: number;
}

const EMPTY_SEARCH_STATE: SearchRequestState = {
  text: "",
  immediate: true,
  nonce: 0,
};

function mapAnimeResult(anime: AnimeResult): SearchResult {
  const isMovie = anime.format === MediaFormat.MOVIE;

  const cleanDescription = (anime.description ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/&[a-z]+;/gi, " ")
    .trim();

  const rating =
    anime.averageScore !== null ? Math.round(anime.averageScore) / 10 : 0;

  return {
    id: anime.id,
    title:
      anime.title.english ??
      anime.title.romaji ??
      anime.title.native ??
      "Unknown Title",
    type: isMovie ? "movie" : "anime",
    genre: anime.genres.slice(0, 3),
    year: anime.seasonYear ?? anime.startDate.year ?? 0,
    rating,
    image: anime.coverImage.large ?? anime.coverImage.medium ?? "",
    description: cleanDescription,
  };
}

function useDebouncedSearch(searchState: SearchRequestState, delay = 500) {
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const trimmed = searchState.text.trim();
    if (!trimmed) {
      if (timerRef.current) clearTimeout(timerRef.current);
      abortRef.current?.abort();
      setResults([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    if (timerRef.current) clearTimeout(timerRef.current);
    abortRef.current?.abort();

    const controller = new AbortController();
    abortRef.current = controller;

    const executeSearch = async () => {
      if (controller.signal.aborted) return;
      addRecentSearch(trimmed);

      try {
        const { results: animes } = await searchAnimes(
          { query: trimmed, perPage: 20 },
          controller.signal
        );
        if (controller.signal.aborted) return;
        setResults(animes.map(mapAnimeResult));
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;
        const friendly = notifyApiError(err, "search");
        setError(friendly || "Search failed. Please try again.");
        setResults([]);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    if (searchState.immediate) {
      void executeSearch();
    } else {
      timerRef.current = setTimeout(() => {
        void executeSearch();
      }, delay);
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      controller.abort();
    };
  }, [searchState.text, searchState.immediate, searchState.nonce, delay]);

  return { results, loading, error };
}

function ResultCard({
  result,
  onSelect,
}: {
  result: SearchResult;
  onSelect: (title: string) => void;
}) {
  const animeHrf = getAnimeId(result.title, result.id);
  const url = `/anime/${animeHrf}`;

  return (
    <Link
      to={url}
      onClick={() => onSelect(result.title)}
      className="w-full flex items-start gap-3 px-4 py-3 hover:bg-primary/10 transition-colors text-left group hover:cursor-pointer"
    >
      <CustomImage
        src={result.image}
        alt={result.title}
        width={70}
        height={70}
        className="w-18 h-24 object-cover shrink-0 ring-1 ring-primary/50"
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[16px] text-foreground truncate group-hover:text-primary transition-colors">
            {result.title}
          </span>
          <Badge
            variant="outline"
            className="text-[12px] px-1.5 py-0 border-primary/50 text-primary/50 flex items-center gap-1 rounded-none"
          >
            {result.type === "anime" ? <Tv size={9} /> : <Film size={9} />}
            {result.type === "anime" ? "Anime" : "Movie"}
          </Badge>
        </div>
        <p className="text-xs text-foreground/50 mt-0.5 line-clamp-2">{result.description}</p>
        <div className="flex items-center gap-2 mt-1">
          <span className="text-[14px] text-yellow-500">★ {result.rating}</span>
          <span className="text-[13px] text-foreground/30">·</span>
          <span className="text-[13px] text-foreground/30">{result.year}</span>
          {result.genre.slice(0, 2).map((g) => (
            <span
              key={g}
              className="text-[13px] text-violet-400/70 bg-violet-500/10 px-1.5 py-0.5"
            >
              {g}
            </span>
          ))}
        </div>
      </div>
    </Link>
  );
}

function EmptyState({ query }: { query: string }) {
  if (!query) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-3">
        <div className="w-14 h-14 bg-primary/10 flex items-center justify-center">
          <Search size={22} className="text-primary/50" />
        </div>
        <p className="text-sm font-medium text-foreground/50">Start typing to search</p>
        <p className="text-xs text-foreground/30">Find anime, anime movies, and more</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center justify-center py-12 gap-3">
      <div className="w-14 h-14 bg-primary/10 flex items-center justify-center">
        <Search size={22} className="text-primary/50" />
      </div>
      <p className="text-sm font-medium text-foreground/50">No results for &quot;{query}&quot;</p>
      <p className="text-xs text-foreground/30">Try a different title or genre</p>
    </div>
  );
}

const SearchComponent = () => {
  const [open, setOpen] = useState(false);
  const [searchState, setSearchState] =
    useState<SearchRequestState>(EMPTY_SEARCH_STATE);
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    getRecentSearches()
  );
  const [trendingSearches, setTrendingSearches] = useState<string[]>(() =>
    getTrendingSearches()
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogInputRef = useRef<HTMLInputElement>(null);

  const query = searchState.text;
  const { results, loading, error } = useDebouncedSearch(searchState);

  const syncFromStorage = useCallback(() => {
    setRecentSearches(getRecentSearches());
    setTrendingSearches(getTrendingSearches());
  }, []);

  useEffect(() => {
    syncFromStorage();
    return subscribeSearchStorage(syncFromStorage);
  }, [syncFromStorage]);

  const handleOpenChange = useCallback((v: boolean) => {
    if (!v) {
      setOpen(false);
      setSearchState(EMPTY_SEARCH_STATE);
    }
  }, []);

  const openDialog = useCallback(() => {
    syncFromStorage();
    setOpen(true);
    setTimeout(() => dialogInputRef.current?.focus(), 50);
  }, [syncFromStorage]);

  const closeDialog = useCallback(() => {
    setOpen(false);
    setSearchState(EMPTY_SEARCH_STATE);
  }, []);

  const handleSelect = useCallback(
    (title: string) => {
      addRecentSearch(title);
      closeDialog();
    },
    [closeDialog]
  );

  const handleTermClick = useCallback((term: string) => {
    const trimmed = term.trim();
    if (!trimmed) return;
    setSearchState((prev) => ({
      text: trimmed,
      immediate: true,
      nonce: prev.nonce + 1,
    }));
    setTimeout(() => dialogInputRef.current?.focus(), 50);
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        openDialog();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [openDialog]);

  const showEmpty = !loading && !error && results.length === 0;
  const showResults = !loading && !error && results.length > 0;

  return (
    <>
      <div className="flex items-center gap-2 relative">
        <div className="relative hidden md:block">
          <Input
            ref={inputRef}
            type="text"
            placeholder="Search anime, movies, and more..."
            readOnly
            onFocus={openDialog}
            onClick={openDialog}
            className="w-80 lg:w-96 h-10 rounded-none cursor-pointer pr-10 bg-background/60 border-white/10 text-sm placeholder:text-muted-foreground/50 focus-visible:ring-0 focus-visible:ring-offset-0"
          />
          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
            <kbd className="hidden lg:inline-flex items-center gap-1 text-[10px] text-muted-foreground/40 bg-white/5 border border-white/10 px-1.5 py-0.5">
              ⌘K
            </kbd>
            <Search size={16} className="text-muted-foreground/50" />
          </div>
        </div>

        <Button
          variant="outline"
          size="icon"
          onClick={openDialog}
          aria-label="Open search"
          className="h-10 w-10 rounded-none md:hidden border-white/10 bg-background/60"
        >
          <Search size={18} className="text-muted-foreground/50" />
        </Button>
      </div>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          className="p-0 gap-0 max-w-2xl w-full border border-border bg-background shadow-2xl overflow-hidden"
          style={{ "--tw-ring-shadow": "none" } as React.CSSProperties}
        >
          <DialogTitle className="sr-only">Search</DialogTitle>

          <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
            {loading ? (
              <Loader2 size={18} className="text-primary animate-spin flex-shrink-0" />
            ) : (
              <Search size={18} className="text-muted-foreground/50 flex-shrink-0" />
            )}
            <input
              ref={dialogInputRef}
              value={query}
              onChange={(e) =>
                setSearchState({
                  text: e.target.value,
                  immediate: false,
                  nonce: 0,
                })
              }
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  closeDialog();
                  return;
                }
                if (e.key === "Enter") {
                  e.preventDefault();
                  const trimmed = query.trim();
                  if (trimmed) {
                    setSearchState((prev) => ({
                      text: trimmed,
                      immediate: true,
                      nonce: prev.nonce + 1,
                    }));
                  }
                }
              }}
              placeholder="Search anime, anime movies more..."
              className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/50 outline-none"
              autoComplete="off"
              spellCheck={false}
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search query"
                onClick={() => setSearchState(EMPTY_SEARCH_STATE)}
                className="text-muted-foreground/50 rounded-none hover:text-foreground transition-colors shrink-0 border-r pr-2"
              >
                <X size={16} />
              </button>
            )}
            <DialogClose className="text-muted-foreground/50 rounded-none hover:text-primary hover:border-primary transition-colors shrink-0 bg-transparent h-7 w-7 flex items-center justify-center border">
              <X size={16} />
            </DialogClose>
          </div>

          <div className="max-h-105 overflow-y-auto overscroll-contain">
            {error && (
              <div className="px-4 py-3 text-sm text-red-400">{error}</div>
            )}

            {loading && (
              <div className="px-4 py-3 space-y-3">
                <div className="h-3 w-1/5 mb-2 bg-primary/10 animate-pulse" />
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex gap-3 animate-pulse">
                    <div className="w-18 h-24 bg-primary/10 shrink-0" />
                    <div className="flex-1 space-y-2 py-1">
                      <div className="h-5 bg-primary/10 w-2/5" />
                      <div className="h-2.5 bg-primary/10 w-4/5" />
                      <div className="h-2.5 bg-primary/10 w-4/8" />
                      <div className="h-3 bg-primary/10 w-1/4" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {showResults && (
              <div className="py-2">
                <p className="text-[10px] uppercase tracking-widest text-foreground/30 px-4 py-2">
                  Results — {results.length} found
                </p>
                {results.map((r) => (
                  <ResultCard key={r.id} result={r} onSelect={handleSelect} />
                ))}
              </div>
            )}

            {showEmpty && (
              <>
                <EmptyState query={query} />

                {!query && recentSearches.length > 0 && (
                  <div className="px-4 pb-4">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-[10px] uppercase tracking-widest text-foreground/30 flex items-center gap-1.5">
                        <Clock size={10} /> Recent
                      </p>
                      <button
                        type="button"
                        onClick={clearRecentSearches}
                        className="text-[10px] uppercase tracking-widest text-foreground/30 hover:text-foreground/70 transition-colors cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {recentSearches.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => handleTermClick(s)}
                          className="text-xs px-3 py-1.5 rounded-full bg-white/5 text-white/50 hover:bg-white/10 hover:text-white/80 transition-colors border border-white/8"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {!query && trendingSearches.length > 0 && (
                  <div className="px-4 pb-5">
                    <p className="text-[10px] uppercase tracking-widest text-foreground/30 mb-2 flex items-center gap-1.5">
                      <TrendingUp size={10} /> Trending
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {trendingSearches.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => handleTermClick(s)}
                          className="text-xs px-3 py-1.5 rounded-full bg-violet-500/10 text-violet-400/70 hover:bg-violet-500/20 hover:text-violet-300 transition-colors border border-violet-500/20"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="border-t border-white/8 px-4 py-2 flex items-center gap-3 text-[10px] text-foreground/30">
            <span>
              <kbd className="bg-white/5 border border-white/10 px-1 py-0.5">↵</kbd>{" "}
              search
            </span>
            <span>
              <kbd className="bg-white/5 border border-white/10 px-1 py-0.5">Esc</kbd>{" "}
              close
            </span>
            <span className="ml-auto">Powered by AniList</span>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default SearchComponent;
